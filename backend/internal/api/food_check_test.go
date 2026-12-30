package api

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestFoodCheckLimits(t *testing.T) {
	var c foodCheckCounter
	now := time.Date(2026, 12, 30, 12, 0, 0, 0, time.UTC)
	me := uuid.New()
	if !c.take(me, maxCutoutsPerPerson, now) {
		t.Fatal("the first checks should be allowed")
	}
	if c.take(me, 1, now) {
		t.Error("one person went over their limit")
	}
	for range maxCutoutsInTotal/maxCutoutsPerPerson - 1 {
		if !c.take(uuid.New(), maxCutoutsPerPerson, now) {
			t.Fatal("other people have their own limit")
		}
	}
	if c.take(uuid.New(), 1, now) {
		t.Error("everyone together went over the limit")
	}
	if !c.take(me, 1, now.Add(24*time.Hour)) {
		t.Error("a new day should start over")
	}
}
