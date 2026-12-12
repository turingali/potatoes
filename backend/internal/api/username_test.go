package api

import "testing"

func TestUsernameBase(t *testing.T) {
	for _, c := range []struct{ email, name, want string }{
		{"alifaizan1963@gmail.com", "", "alifaizan1963"},
		{"Ali.Faizan+food@gmail.com", "", "ali_faizan"},
		{"1997runner@example.com", "", "cook_1997runner"},
		{"", "Strava Athlete", "strava_athlete"},
		{"", "", "cook_"},
		{"admin@example.com", "", "admin_cook"},
		{"a@x.io", "", "a__"},
		{"averyveryverylongemailname@x.io", "", "averyveryverylon"},
	} {
		got := usernameBase(c.email, c.name)
		if got != c.want {
			t.Errorf("usernameBase(%q, %q) = %q, want %q", c.email, c.name, got, c.want)
		}
		if _, err := normalizeUsername(got); err != nil && !reservedUsernames[got] {
			t.Errorf("%q isn't a valid cook name: %v", got, err)
		}
	}
}
