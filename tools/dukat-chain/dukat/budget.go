package dukat

import (
	"context"
	"fmt"
	"strings"
	"time"

	"cosmossdk.io/math"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// The contributor pool has a budget for each year (the owner's choice of 26 December 2026). A day's part is a 365th of
// what the pool held free when the year began, and of everything that has come in since. Two thirds of a day are for
// the daily jobs and one third for the planet's new ground. What a day does not pay stays in the pool.
const (
	yearDays = 365
	// A planet doubles four times in about a day, so a find takes a quarter of the grounds' third.
	groundsADay = 4
	// groundDays is how many days of the grounds' part may wait for a finder.
	groundDays = 2
)

// budget is what the pool has paid in a year, and what waits for those who find new ground.
type budget struct {
	year   int
	spent  math.Int
	ground math.Int
}

func yearOf(day int64) int { return time.Unix(day*Day, 0).UTC().Year() }

func (k Keeper) budget(ctx context.Context) (budget, error) {
	b := budget{yearOf(today(ctx)), math.ZeroInt(), math.ZeroInt()}
	data, err := k.store.OpenKVStore(ctx).Get(budgetKey)
	if err != nil || data == nil {
		return b, err
	}
	var year int
	parts := strings.Split(string(data), " ")
	if len(parts) != 3 {
		return b, fmt.Errorf("the pool's budget: %q", data)
	}
	if _, err := fmt.Sscan(parts[0], &year); err != nil {
		return b, err
	}
	spent, ok1 := math.NewIntFromString(parts[1])
	ground, ok2 := math.NewIntFromString(parts[2])
	if !ok1 || !ok2 {
		return b, fmt.Errorf("the pool's budget: %q", data)
	}
	if year == b.year {
		b.spent = spent // a new year begins with what the pool holds then
	}
	b.ground = ground
	return b, nil
}

func (k Keeper) setBudget(ctx context.Context, b budget) error {
	return k.store.OpenKVStore(ctx).Set(budgetKey, fmt.Appendf(nil, "%d %s %s", b.year, b.spent, b.ground))
}

// dayBudget is what the pool may pay in one day of this year.
func (k Keeper) dayBudget(ctx context.Context, b budget) (math.Int, error) {
	promised, err := k.promised(ctx) // kept aside for the trainers
	if err != nil {
		return math.ZeroInt(), err
	}
	free := k.contributors(ctx).Sub(promised)
	if free.IsNegative() {
		free = math.ZeroInt()
	}
	return free.Add(b.spent).QuoRaw(yearDays), nil
}

// DayBudget is what the pool pays in a day: for the jobs, and for the planet's new ground.
func (k Keeper) DayBudget(ctx context.Context) (jobs, ground math.Int, err error) {
	b, err := k.budget(ctx)
	if err != nil {
		return math.ZeroInt(), math.ZeroInt(), err
	}
	day, err := k.dayBudget(ctx, b)
	ground = day.QuoRaw(3)
	return day.Sub(ground), ground, err
}

// newDay sets the grounds' third of a day aside, and answers what the day's jobs may share.
func (k Keeper) newDay(ctx context.Context) (math.Int, budget, error) {
	b, err := k.budget(ctx)
	if err != nil {
		return math.ZeroInt(), b, err
	}
	day, err := k.dayBudget(ctx, b)
	if err != nil {
		return math.ZeroInt(), b, err
	}
	ground := day.QuoRaw(3)
	b.ground = math.MinInt(b.ground.Add(ground), ground.MulRaw(groundDays))
	return day.Sub(ground), b, nil
}

// spend pays one account out of the pool and counts it in the year.
func (k Keeper) spend(ctx context.Context, b *budget, to sdk.AccAddress, amount math.Int) error {
	b.spent = b.spent.Add(amount)
	return k.bank.SendCoinsFromModuleToAccount(ctx, ContributorsName, to, sdk.NewCoins(sdk.NewCoin(Denom, amount)))
}
