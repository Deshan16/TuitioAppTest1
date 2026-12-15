package enrollment

import (
	"context"
	"log/slog"
	"time"
)

// RunAutoEnd ends ongoing sessions once their time is up (start + duration + any
// extra minutes), when an admin has switched automatic ending on. It stops with ctx.
func (h *Handler) RunAutoEnd(ctx context.Context) {
	t := time.NewTicker(30 * time.Second)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			tag, err := h.db.Exec(ctx, `
				UPDATE session s
				SET status = 'completed',
				    actual_end_time = s.actual_start_time + make_interval(mins => c.duration::int + s.extra_minutes)
				FROM course c
				WHERE c.course_id = s.course_id AND s.status = 'ongoing'
				  AND s.actual_start_time + make_interval(mins => c.duration::int + s.extra_minutes) <= now()
				  AND EXISTS (SELECT 1 FROM setting WHERE key = 'auto_end' AND value = 'true')`)
			if err != nil {
				slog.Error("auto end", "err", err)
			} else if n := tag.RowsAffected(); n > 0 {
				slog.Info("auto-ended sessions", "count", n)
			}
		}
	}
}
