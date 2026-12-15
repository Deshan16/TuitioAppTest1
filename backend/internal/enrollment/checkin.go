package enrollment

import (
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/auth"
	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type checkInClass struct {
	CourseID  int    `json:"course_id"`
	Subject   string `json:"subject"`
	Teacher   string `json:"teacher"`
	Room      string `json:"room"`
	Start     string `json:"start_time"`
	End       string `json:"end_time"`
	Present   bool   `json:"present"`
	Status    string `json:"status"` // scheduled, ongoing, completed, cancelled
	Late      bool   `json:"late"`
	ThisMonth int64  `json:"this_month_cents" db:"-"`
	LastMonth int64  `json:"last_month_cents" db:"-"`
	Admission int64  `json:"admission_cents" db:"-"`
}

type checkInResult struct {
	StudentID int64          `json:"student_id"`
	Name      string         `json:"name"`
	Grade     string         `json:"grade"`
	Classes   []checkInClass `json:"classes"`
}

// checkIn finds a student by card number, marks them present for the class
// starting nearest to now, and returns today's classes with fees owed.
// A card is open for a class from 60 minutes before it starts until it ends.
func (h *Handler) checkIn(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Card int64 `json:"card"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	ctx := r.Context()
	user, _ := auth.UserFrom(ctx)
	res := checkInResult{StudentID: in.Card}
	loc := time.FixedZone("Asia/Colombo", 5*3600+1800)
	now := time.Now().In(loc)
	today := now.Format(time.DateOnly)

	err := pgx.BeginFunc(ctx, h.db, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx, `
			SELECT st.student_name, g.grade_name FROM student st
			JOIN grade g USING (grade_id) WHERE st.student_id = $1`,
			in.Card).Scan(&res.Name, &res.Grade); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO session (course_id, class_room_id, session_date, start_time, end_time)
			SELECT c.course_id, c.class_room_id, $2::text::date, c.start_time,
			       c.start_time + make_interval(mins => c.duration)
			FROM course c JOIN enrollment e USING (course_id)
			WHERE e.student_id = $1 AND e.left_on IS NULL AND e.enrolled_on <= $2::text::date
			  AND c.is_active AND c.weekday = extract(isodow FROM $2::text::date)
			ON CONFLICT (course_id, session_date) DO NOTHING`, in.Card, today); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO attendance (student_id, session_id, marked_by, status)
			SELECT $1, s.session_id, $3,
			       CASE WHEN s.actual_start_time IS NOT NULL AND now() > s.actual_start_time
			            THEN 'late' ELSE 'present' END
			FROM session s JOIN enrollment e USING (course_id)
			WHERE e.student_id = $1 AND e.left_on IS NULL AND e.enrolled_on <= s.session_date
			  AND s.session_date = $2::text::date AND s.status IN ('scheduled', 'ongoing')
			  AND $4::text::timestamp BETWEEN s.session_date + s.start_time - interval '1 hour'
			                              AND s.session_date + s.end_time
			ORDER BY abs(extract(epoch FROM s.session_date + s.start_time - $4::text::timestamp))
			LIMIT 1
			ON CONFLICT (student_id, session_id) DO UPDATE
			SET status = excluded.status, marked_by = excluded.marked_by, marked_at = now()
			WHERE attendance.status = 'absent'`,
			in.Card, today, user.ID, now.Format(time.DateTime)); err != nil {
			return err
		}
		rows, err := tx.Query(ctx, `
			SELECT c.course_id, su.subject_name, t.teacher_name, cr.class_room_name,
			       to_char(s.start_time, 'HH24:MI'), to_char(s.end_time, 'HH24:MI'),
			       coalesce(a.status <> 'absent', false), s.status, coalesce(a.status = 'late', false)
			FROM session s
			JOIN course c USING (course_id)
			JOIN subject su USING (subject_id)
			JOIN teacher t USING (teacher_id)
			JOIN class_room cr ON cr.class_room_id = s.class_room_id
			JOIN enrollment e ON e.course_id = s.course_id AND e.student_id = $1
			LEFT JOIN attendance a ON a.session_id = s.session_id AND a.student_id = $1
			WHERE s.session_date = $2::text::date
			  AND e.left_on IS NULL AND e.enrolled_on <= s.session_date
			ORDER BY s.start_time`, in.Card, today)
		if err != nil {
			return err
		}
		res.Classes, err = pgx.CollectRows(rows, pgx.RowToStructByPos[checkInClass])
		return err
	})
	if errors.Is(err, pgx.ErrNoRows) {
		httpapi.Error(w, http.StatusNotFound, "no student has this card number")
		return
	}
	if err != nil {
		httpapi.DBError(w, err)
		return
	}

	first := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, loc)
	for i := range res.Classes {
		c := &res.Classes[i]
		id := ref{in.Card, c.CourseID}
		for _, back := range []int{0, 1} {
			month := first.AddDate(0, -back, 0).Format(time.DateOnly)
			s, err := loadSummary(ctx, h.db, id, month)
			if errors.Is(err, errFeesNotSet) {
				continue
			}
			if err != nil {
				httpapi.DBError(w, err)
				return
			}
			if back == 0 {
				c.ThisMonth, c.Admission = s.MonthlyBalance, s.AdmissionBalance
			} else {
				c.LastMonth = s.MonthlyBalance
			}
		}
	}
	httpapi.JSON(w, http.StatusOK, res)
}
