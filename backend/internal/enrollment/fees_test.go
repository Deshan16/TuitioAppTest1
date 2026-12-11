package enrollment

import "testing"

func TestMonthlyDue(t *testing.T) {
	for attended, want := range map[int]int64{0: 0, 1: 1000, 2: 1000, 3: 2000, 4: 2000, 5: 2000} {
		if got := monthlyDue(2000, attended); got != want {
			t.Errorf("attended %d: got %d, want %d", attended, got, want)
		}
	}
}
