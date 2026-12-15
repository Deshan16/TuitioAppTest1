package enrollment

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type inputError string

func (e inputError) Error() string { return string(e) }

var (
	errBadState      = errors.New("that is not possible for the class in its current state")
	errHasAttendance = errors.New("students are already marked present for this class")
	errClash         = errors.New("that time clashes with another class of this teacher, or in this hall")
)

type actionInput struct {
	Action    string `json:"action"` // start, end, extend, cancel, reinstate, reschedule
	Note      string `json:"note"`
	Force     bool   `json:"force"`
	Minutes   int    `json:"minutes"`    // for extend
	StartTime string `json:"start_time"` // HH:MM, for reschedule
}

func (h *Handler) sessionAction(w http.ResponseWriter, r *http.Request) {
	var in actionInput
	if !httpapi.Decode(w, r, &in) {
		return
	}
	course, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid class")
		return
	}
	writeActionResult(w, h.applyAction(r.Context(), course, r.PathValue("date"), in))
}

func writeActionResult(w http.ResponseWriter, err error) {
	var bad inputError
	switch {
	case err == nil:
		w.WriteHeader(http.StatusNoContent)
	case errors.As(err, &bad):
		httpapi.Error(w, http.StatusBadRequest, bad.Error())
	case errors.Is(err, pgx.ErrNoRows):
		httpapi.Error(w, http.StatusBadRequest, "there is no class on that date")
	case errors.Is(err, errBadState), errors.Is(err, errHasAttendance), errors.Is(err, errClash):
		httpapi.Error(w, http.StatusConflict, err.Error())
	default:
		httpapi.DBError(w, err)
	}
}

// applyAction changes one dated class. Sessions are created on demand, so a future date works.
func (h *Handler) applyAction(ctx context.Context, course int, date string, in actionInput) error {
	if _, err := time.Parse(time.DateOnly, date); err != nil {
		return inputError("invalid date")
	}
	today := time.Now().In(colombo).Format(time.DateOnly)
	switch in.Action {
	case "start":
		if date != today {
			return inputError("a class can only be started on its own day")
		}
	case "extend":
		if in.Minutes < 1 || in.Minutes > 240 {
			return inputError("minutes must be between 1 and 240")
		}
	case "reschedule":
		if _, err := time.Parse("15:04", in.StartTime); err != nil {
			return inputError("start_time must be HH:MM")
		}
		if date < today {
			return inputError("a past class cannot be changed")
		}
	}
	return pgx.BeginFunc(ctx, h.db, func(tx pgx.Tx) error {
		run := func(q string, args ...any) error {
			_, err := tx.Exec(ctx, q, args...)
			return err
		}
		if err := run(`
			INSERT INTO session (course_id, class_room_id, session_date, start_time, end_time)
			SELECT course_id, class_room_id, $2::text::date, start_time,
			       start_time + make_interval(mins => duration)
			FROM course
			WHERE course_id = $1 AND is_active AND weekday = extract(isodow FROM $2::text::date)
			ON CONFLICT (course_id, session_date) DO NOTHING`, course, date); err != nil {
			return err
		}
		var id int64
		var status string
		var room int
		if err := tx.QueryRow(ctx, `
			SELECT session_id, status, class_room_id FROM session
			WHERE course_id = $1 AND session_date = $2::text::date FOR UPDATE`,
			course, date).Scan(&id, &status, &room); err != nil {
			return err
		}
		switch {
		case in.Action == "start" && status == "scheduled":
			return run(`UPDATE session SET status = 'ongoing', actual_start_time = now() WHERE session_id = $1`, id)
		case in.Action == "end" && status == "ongoing":
			return run(`UPDATE session SET status = 'completed', actual_end_time = now() WHERE session_id = $1`, id)
		case in.Action == "extend" && status == "ongoing":
			return run(`UPDATE session SET extra_minutes = extra_minutes + $2 WHERE session_id = $1`, id, in.Minutes)
		case in.Action == "cancel" && status == "scheduled":
			var present int
			if err := tx.QueryRow(ctx, `SELECT count(*) FROM attendance
				WHERE session_id = $1 AND status <> 'absent'`, id).Scan(&present); err != nil {
				return err
			}
			if present > 0 && !in.Force {
				return errHasAttendance
			}
			return run(`UPDATE session SET status = 'cancelled', note = $2 WHERE session_id = $1`, id, in.Note)
		case in.Action == "reinstate" && status == "cancelled":
			return run(`UPDATE session SET status = 'scheduled', note = NULL WHERE session_id = $1`, id)
		case in.Action == "reschedule" && status == "scheduled":
			// Compare with the day's other classes, including ones not yet created as sessions.
			var clash bool
			if err := tx.QueryRow(ctx, `
				WITH me AS (SELECT teacher_id AS t, duration::int AS d FROM course WHERE course_id = $1),
				mv AS (SELECT $2::text::date + $3::text::time AS s,
				              $2::text::date + $3::text::time + make_interval(mins => (SELECT d FROM me)) AS e),
				others AS (
				  SELECT o.session_date + o.start_time AS s, o.session_date + o.end_time AS e,
				         oc.teacher_id AS t, o.class_room_id AS r
				  FROM session o JOIN course oc USING (course_id)
				  WHERE o.session_date = $2::text::date AND o.status <> 'cancelled' AND o.session_id <> $4
				  UNION ALL
				  SELECT $2::text::date + oc.start_time,
				         $2::text::date + oc.start_time + make_interval(mins => oc.duration::int),
				         oc.teacher_id, oc.class_room_id
				  FROM course oc
				  WHERE oc.is_active AND oc.course_id <> $1 AND oc.weekday = extract(isodow FROM $2::text::date)
				    AND NOT EXISTS (SELECT 1 FROM session x
				                    WHERE x.course_id = oc.course_id AND x.session_date = $2::text::date)
				)
				SELECT EXISTS (SELECT 1 FROM others o, mv, me
				               WHERE (o.t = me.t OR o.r = $5) AND tsrange(o.s, o.e) && tsrange(mv.s, mv.e))`,
				course, date, in.StartTime, id, room).Scan(&clash); err != nil {
				return err
			}
			if clash {
				return errClash
			}
			return run(`
				UPDATE session SET start_time = $2::text::time,
				  end_time = $2::text::time + make_interval(mins => (SELECT duration::int FROM course WHERE course_id = $3))
				WHERE session_id = $1`, id, in.StartTime, course)
		}
		return errBadState
	})
}
