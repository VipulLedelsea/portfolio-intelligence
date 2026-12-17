# Chart-pattern backtest (research only, not shipped)

Run from this folder: download the S&P 500 constituent list, then:

```bash
curl -s https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv -o sp500.csv
node fetch.mjs          # 5 years of daily bars from Robinhood -> bars.json
node backtest.mjs 20    # hold period in trading days (try 10, 20, 40)
```

Signals fire at the close; entry is the next open; 0.1% cost per side; one open trade per stock; rules are fixed up front, not tuned. Strategies: 52-week high (with and without volume), bull flag (12% and 20% poles), cup and handle, daily Supertrend flip with ADX. Controls: any stock-day, above the 200-day average, and any stock up 20%+ in 20 days.

## Results (2022-11 to 2026-10, 503 stocks, 2026-11-05)

- **Cup and handle:** no edge. Below the above-200-day baseline at every hold, and about zero in the later half.
- **Bull flag (20% pole):** looks strong (+1.5% at 20 days, +4.4% at 40 days over baseline) but the no-pattern control "up 20%+ in 20 days" did better (+3.1% and +7.0%). The flag adds nothing beyond having surged.
- **52-week high + volume:** +0.35% to +0.75% over baseline at 10 to 20 days, about +0.1% at 40 days, and beat the baseline in only about half of months.
- **Daily Supertrend flip + ADX:** strong in the first half, about zero in the second. Regime-dependent.
- **Major caveat, survivorship bias:** the universe is today's S&P 500, which includes stocks that were added because they rose. The surge control returning about 7% in 40 days (roughly 60% a year) is a symptom. Momentum and breakout results are inflated, so none of the positive results can be trusted without a point-in-time universe.

## Short-hold rerun with exits (backtest2.mjs, 2026-11-05)

`node backtest2.mjs 5 1.5` holds at most 5 trading days, with a 1.5 ATR stop and exits at 50%, 75%, 90% or 100% of target 1 (target 1 = 2R, R = max(2 ATR, 1.25%), as in the holdings tracker).

- No strategy shows a clear edge: means are about -0.4% to +0.15% per trade after 0.2% costs, against a baseline near 0%.
- Target 1 is reached in only 1 to 4% of 5-day trades; 50% of the way is reached about 17 to 21% of the time. A 2R target is too far for a one-week hold.
- Exit rules cannot create profit from random entries. Only entries with real predictive power can, and none of these showed any beyond the survivorship-biased "up 20%" control.

## Near-target fraction sweep (backtest3.mjs, 2026-11-05)

`node backtest3.mjs 5` uses scanner-like levels (R = max(2 x 4H ATR, 1.25%), stop at 1R, target 1 at 2R, with the 4H ATR approximated as 0.55 of a daily ATR) and exits at 50% to 100% of target 1.

- Differences between fractions are a few hundredths of a percent per trade, well inside noise. Lower fractions raise the win rate (about 51% at 50% vs 45% at 90%) but not the average return.
- 90% is at or near the best mean in every set tested and is reached in 17 to 20% of 5-day trades, so it is kept. It is not a source of edge: every entry set, including the daily Supertrend approximation, averaged about zero or below after costs.

## Weakness (outlook) exits (backtest4.mjs, 2026-11-05)

`node backtest4.mjs 5` adds an exit at the next open when the outlook turns bad during a 5-day hold, on top of the 1R stop and 90%-of-target exit. Rules tested: daily Supertrend turns down, close below the 5- or 10-day average, two down closes in a row, and a bearish close on heavy volume.

- None helped. Changes in average return were within about 0.05% either way, and on the uptrend baseline the 5-day-average rule cut the average from -0.06% to -0.12% and the win rate from 43% to 37%, while exiting 58% of trades.
- Over one week, stock moves tend to partly reverse, so selling on short-term weakness mostly sells dips.
- Not tested: the holdings tracker's 4H Supertrend exit, because long 4H history is not available from the data source.

## Point-in-time rerun (backtest5.mjs, 2026-11-05)

Membership dates come from `fja05680/sp500` (`sp500_ticker_start_end.csv`, saved as `members.csv`). Signals only count on dates when the stock was actually in the index, and 54 former members that still trade were added (`fetch2.mjs`, `fetch3.mjs`). 56 former members (acquired, merged or delisted) have no data in the source, so some bias remains.

- Bias was real: every result fell. At 20 days, the "up 20%" control went from +1.25% to +0.64% and the 20% bull flag from +1.26% to +0.20%; at 5 days the control fell from +0.32% to +0.05%.
- At a 5-day hold with the near-target exit, no pattern or entry set averaged better than +0.02% per trade (baseline -0.06% to -0.12%). Cup and handle, both flags and 52-week highs without volume were negative.
- The only positive reading was the 20% flag at a 20-day hold with the near-target exit (+0.34%, 152 trades, first half -0.06%, second half +0.75%), which is outside the one-week goal and unstable.
- Decision: chart patterns are not added as trade signals. Revisit only through live track-record data.

## Round two: the FOREX.com patterns (round2.mjs, 2026-11-05)

`node round2.mjs stocks` (point-in-time S&P 500) and `node round2.mjs forex` (13 pairs, `fetch_fx.mjs`). Pivot-based detectors for double top and bottom, head and shoulders and its inverse, ascending, descending and symmetrical triangles, rising and falling wedges, bull flag, and cup and handle in both the after-uptrend and after-downtrend versions. Exits use the pattern's own stop (where it fails) and measured-move target, with holds up to 5 and 20 days, an optional 2-session confirmation, and a scanner-like ATR exit. Every trade is compared with 25 random entries that have the same direction and the same stop and target distances in ATR units.

- **Stocks:** pooled across all patterns, results were worse than matched random entries on a 5-day hold (-0.15% per trade, t -4.4) and no better at 20 days. Long patterns trailed random entries; short patterns were about even. Individual positives at a 20-day hold (confirmed ascending triangle, double bottom, bull flag, t about 2) are within what 50 comparisons produce by chance.
- **Bull flag** was the one consistent positive against random days, in every configuration and both halves. Against a control of stocks that had just surged 20%, it shrank to +0.1 to +0.35% per trade (t 0.3 to 1.1), so it is the surge, not the flag.
- **Forex:** 181 pattern trades over 5 years, pooled -0.15% per trade, worse than matched random entries. Nothing works there, though samples are tiny.
- **Not tested:** support and resistance bounce trades, and intraday patterns.

## Edge search: pullbacks, momentum and wider exits (backtest6.mjs, 2026-11-06)

`node backtest6.mjs` runs five entry sets through six fixed exits, with and without a "SPY above its 200-day average" filter, on the point-in-time S&P 500 (557 symbols, 2022-11 to 2026-11, 0.2% round-trip cost). Every entry set is compared with any stock-day run through the same exit and filter. 60 configurations, so a few look good by chance; read the pattern across configurations, not the single best row.

- **Current entry (daily Supertrend flip + ADX):** about 500 trades, no edge on any exit. At 5 days it averages -0.24%; the second half is worse than the first on every exit of 10 days or longer.
- **Stop width:** the 1.5 ATR stop is hit by about 28% of 5-day trades and hurts the baseline itself (-0.04% with the stop, +0.01% without). A 3 ATR stop on a 10-day hold is hit by about 15%.
- **Buy-the-dip (RSI2 < 10 above the 200-day average, and the sharper RSI2 < 5 and -5% in 3 days version):** the only entry that beat the baseline on all 12 exit and filter combinations, with the edge positive in both halves. Sharper dip, 5-day hold, no stop: +0.43% per trade, 53% wins, PF 1.26, n = 2,175, t 3.7. With a 21-day hold and 3 ATR stop: +1.08% per trade, PF 1.33.
- **52-week high:** negative on every exit.
- **Momentum top decile (12-1 month, monthly):** positive at 10 days (+0.43 to +0.71%) but flat or negative at 21 days and with a trailing stop, and the first half is about zero. Unstable.
- **Caveats:** the 56 former members with no price data (mostly acquired, a few bankrupt) are missing, which flatters dip-buying. The window is mostly a rising market. Trades overlap in time, so t-values are optimistic. No portfolio-level drawdown or position sizing is modelled.

### Robustness check of the dip entry (backtest7.mjs, 2026-11-06)

Main case: RSI2 < 5, close below its 5-day average, down 5% in 3 days, above the 200-day average, 5-day hold, no stop (n = 2,175, +0.43% per trade against +0.01% for any stock-day).

- **By year the edge is uneven:** 2023 was negative (-0.25% vs baseline), 2022 had only 40 trades, and 2024 to 2026 carried it (+0.34% to +0.70%).
- **Overlap removed (weekly buckets):** mean weekly edge +0.35%, t = 2.0 (not 3.7), positive in 59% of 191 weeks.
- **Costs:** the edge over baseline holds, but the absolute mean falls to +0.23% at 0.2% per side and to about zero at 0.3% per side. Fine for liquid large caps, thin if fills are poor.
- **Thresholds:** every one of nine nearby settings beat baseline (+0.14% to +1.04%); deeper dips did better (-8% in 3 days: +1.05%, n = 666).
- **Tail:** trimmed mean +0.37%, median +0.34%, 5th percentile -7.8%, worst trade -24%. The missing delisted names would need to lose an extra 9% on 5% of trades to erase the edge.
- **Portfolio view (10 slots of 10%, 5-day holds):** 1.32x over 3.9 years (7.4% a year), max realized drawdown 16.8%. SPY buy and hold did 1.85x (16.9% a year) with a 19.0% drawdown. The dip strategy did not beat simply holding SPY in this window.
- **10-day hold with 3 ATR stop:** +0.66% per trade (baseline +0.19%), 13% stopped, 5th percentile -10%, worst -27%.

### Lower take-profit and wider stop grid (backtest8.mjs, 2026-11-06)

Target 0.5 to 2 daily ATR, stop 1.5 to 5 daily ATR, holds of 5 and 10 days, on the current entry, two dip entries and any stock-day (typical ATR is 2.6% to 3.4% of price).

- **Win rate responds, expectancy barely does.** On the current entry at a 5-day hold, moving from a 2 ATR target and 1.5 ATR stop to a 0.5 ATR target and 4 ATR stop lifts wins from 47% to 73%, but the average per trade only moves from -0.18% to -0.09%, because the average loss stays near -3.5% against small wins. The best cell (1 ATR target, 4 ATR stop) is -0.04%, and it is +0.18% in the first half and -0.24% in the second.
- **Stops beyond about 3 ATR add nothing.** The 4 and 5 ATR rows match or barely beat 3 ATR in every table.
- **A very low target costs money on entries that have an edge.** On the dip entries, a 0.5 ATR target gives 74% to 77% wins but only +0.05% to +0.21% per trade; a 1 ATR target with a 3 to 5 ATR stop gives +0.41% to +0.46% at 62% to 63% wins; at 10 days a 2 ATR target does best (+0.49% to +0.59%).
- **Exits cannot rescue an entry with no edge.** Any stock-day, run through the same grid, ranges from -0.14% to -0.05% at 5 days.

## Machine learning test (ml_experiment.py, 2026-11-06)

Needs a Python environment with numpy, pandas, scikit-learn and scipy. Walk-forward on the point-in-time S&P 500 (540 symbols, 477,596 stock-days, 39 price, volume, market and cross-sectional-rank features). Each 3-month test block is predicted by a model trained only on data at least 6 days earlier; the target is the 5-day net return minus that day's universe average. 12 folds, out of sample from 2023-11 to 2026-10.

- **No stock-picking edge from price and volume features.** Rank information coefficient: gradient boosting -0.002 (t -1.0 on non-overlapping dates), ridge +0.008 (t 0.4), shuffled-label control -0.006. Decile returns are flat (top minus bottom decile -0.03%).
- **Top-N weekly portfolios are noise.** The shuffled-label control's top 10 (+0.41% per trade) beat the real gradient-boosting top 10 (+0.13%) and matched SPY, which shows how little short portfolio numbers say without the IC.
- **Meta-labeling the dip rule** (can a model pick the better dips?): 19,622 out-of-sample signals, top-third minus bottom-third +0.13% for gradient boosting, -0.13% for ridge, -0.03% for a random score. Rank correlation with outcomes between -0.03 and +0.02. Nothing usable.
- **Most useful features** were long-horizon momentum rank and market trend, with tiny importance.
- **Caveats:** four years, large caps, daily bars only, the 56 missing delisted names, no intraday or fundamental data.

### Volatility and loss-risk model (ml_risk.py, 2026-11-06)

Same walk-forward setup as above, forecasting the next 5-day high-low range relative to each stock's own ATR, then using the forecast for stops, sizing and filtering. 357,319 out-of-sample stock-days; 19,650 dip entries (RSI2 < 10 above the 200-day average).

- **Risk is only modestly forecastable beyond ATR.** R-squared gain over ATR alone: +0.066 for a linear model, +0.062 for gradient boosting. Rank correlation with the actual range 0.541 (ATR) to 0.559.
- **A flat 3 ATR stop is uneven:** it is hit 3% of the time on the calmest predicted-risk decile and 9% on the wildest (6.2% overall).
- **ML-scaled stops add almost nothing** at the same stop-out rate: mean +0.076% for both, worst-5% average -8.87% vs -9.00%. A 3 ATR stop is mostly a disaster stop: it moves the worst-5% average from -10.07% (no stop) to -9.00% and the mean by 0.02%.
- **Inverse-risk sizing** on dip entries cut weekly volatility (2.13% to 1.95%) and the worst week (-7.6% to -5.9%), with inverse ATR doing as well as the ML forecast.
- **Skipping the riskiest 20% of dips (by ML predicted range) raised the mean from +0.196% to +0.271%** (+0.074% per trade, date-clustered 95% interval +0.019% to +0.131%), positive in each of 2023 to 2026. The riskiest 20% averaged -0.10%. Filtering on ATR% alone did not work (-0.089%), and random removal did nothing. The 80% cut was chosen after looking at several, so treat it as a lead, not a result.
- **Dip profits concentrate in market-wide selloffs:** days with 40+ dip signals averaged +0.34% per trade, other days +0.03%. Equal-weight weekly portfolios of dip trades were negative (-0.16% a week).

### Adaptive stops and targets, and market-regime gating (ml_adaptive.py, 2026-11-06)

Path-aware 5-day simulation (stop checked first, gaps handled) on out-of-sample dip entries, 2023-11 to 2026-10. Policies are re-fit on data before each 3-month block.

- **Adaptive exits do not beat a fixed pair.** Today's 3 ATR stop / 1 ATR target: +0.093% per trade (60% wins) on RSI2<10 dips and +0.456% (63%) on sharp dips. Re-fitting the best fixed pair each fold: +0.064% better (95% interval -0.010 to +0.134) on regular dips and -0.020% on sharp dips. Per-regime bucket (market trend x market volatility x stock volatility): +0.005% and +0.005%. ML quantile stop and target: -0.036% and -0.137%, worse.
- **The best pair does shift a little by regime** (stop 4 ATR, target 2 ATR beat 3 and 1 in every market regime, by +0.08% to +0.15%), but it is the same pair everywhere, so a single widening is enough; no adaptive scheme is needed.
- **The market regime matters for whether to trade, not how.** Dip trades with today's exits: ungated +0.09% (regular) and +0.46% (sharp). Taking them only when SPY fell 1.5%+ over 5 days: +0.66% (69% wins, 95% interval +0.31 to +1.00, 4,754 trades on 100 days) and +1.14% (72% wins, 95% interval +0.60 to +1.67, 1,010 trades on 91 days). Market-wide washout (top third of days by share of stocks in a dip state): +0.21% and +0.82%. The skipped trades averaged about zero or negative (-0.09% and +0.01% for the 5-day-drop gate). Calm-market dips lost money (-0.22%). Positive in every year with enough trades.
- **How solid:** the gated trades are clustered in 46 to 110 distinct weeks, so the independent evidence is smaller than the trade counts suggest. Without the three busiest weeks the means are +0.51% and +1.05% (5-day-drop gate). The gates were chosen after seeing that dips cluster in selloffs, so treat this as a strong lead to be confirmed on live picks, not proof.

### Dynamic stop and target rules (ml_monitor.py, 2026-11-06)

Fixed rules, no fitting. Path-aware 5-day long trades, levels move only after a close and the stop only ever moves up. 13 policies on three entry sets: dips while SPY was down 1.5% in 5 days (7,270 trades), all dips (25,492), and any stock-day (161,643, like a holding bought at random). Base case is a static 4 ATR stop and 2 ATR target.

- **No rule that moves levels raised the average return.** Every policy was at or below the static base on all three sets, by -0.004% to -0.082% per trade; many 95% intervals (date-clustered) sit below zero.
- **They trade return for a smaller loss tail.** Breakeven stop after +1 ATR: average loss -2.30% vs -2.97% and 5th-percentile trade about the same, but the win rate falls from 58% to 50% and the mean by 0.06%. A 2 ATR trailing stop cuts the 5th-percentile trade from -9.27% to -7.74% and costs 0.08% per trade.
- **Closest to free:** tighten the stop when SPY falls 2% in a day (-0.005% to -0.004%, about 5% of trades touched) and from day 3 pull the stop to 2 ATR under the close (-0.004% on random stock-days, -0.026% on stressed dips).
- **Today's levels lose to 4 and 2.** The 3 ATR stop / 1 ATR target now in the app averaged 0.06% to 0.07% less per trade than 4 / 2 on all three sets (interval below zero on two of them), although it wins more often (59% to 66% vs 51% to 58%).

### Target distance (ml_monitor.py targets, 2026-11-06)

Stop 4 ATR with a target at 0.75 / 1 / 1.5 / 2 / 3 ATR, on stressed dips, all dips and random stock-days: the target is reached 59% to 67% / 48% to 55% / 30% to 35% / 18% to 21% / 6% to 7% of the time, and the win rate is 65% to 72% / 59% to 66% / 53% to 60% / 51% to 58% / 50% to 57%. Average return rises with distance up to about 2 ATR (for example +0.52% at 1 ATR and +0.56% at 2 ATR on stressed dips) and is flat beyond. A 4 ATR stop beats a 3 ATR stop at every target by 0.02% to 0.03% per trade, with 2% instead of 5% of trades stopped out. The app now uses target 1 at 1 ATR and target 2 at 2 ATR.

### Conservative stops (ml_monitor.py conservative, 2026-11-06)

Stop 1.5 to 4 ATR against targets 1, 1.5 and 2 ATR. Tighter stops cost little return and shrink the tail: on stressed dips, stop 2 ATR / target 1.5 ATR averaged +0.49% against +0.56% for 4 / 1.5, with 13.6% of trades stopped out instead of 2.1% and the worst 5% of trades averaging -8.0% instead of -9.2%. Stop 1.5 ATR was stopped out on 21% to 28% of trades and gave up more. The app now uses stop 2 ATR, target 1 at 1 ATR and target 2 at 2 ATR, which puts reward equal to risk at target 2. The protective ratchet was tested at a 4 ATR starting stop and has not been re-tested at 2.

### Chart-based levels (ml_chart.py, 2026-11-06)

Stops under the 3-, 5-, 10- and 20-day low (minus 0.25 ATR, kept between 1 and 3 ATR), targets at the 5-, 10- and 20-day high or the 5-, 10- and 20-day average (kept between 0.5 and 3 ATR), against ATR levels, on stressed dips, all dips and random stock-days (5-day holds, same entries and costs as above).

- **Stops under swing lows lost on every set.** On stressed dips every chart stop averaged 0.07% to 0.25% less per trade than a 2 ATR stop. A dip puts the stock at or near a fresh low, so a swing-low stop sits only about 1 ATR (2.5% to 3% of price) below the entry and was hit by 30% to 39% of trades, against 14% for 2 ATR. The 20-day low was the least bad, and still lost 0.07%.
- **Targets at prior highs are far and rarely reached.** Reached 10% to 16% of the time at 2.4 to 3 ATR, with no gain in return. Targets at moving averages were close (about 1 ATR) and reached about half the time, but returned less.
- **Hybrids that use the chart only to pull levels in did not help either.** A stop at the closer of 2 ATR and the 20-day low cost 0.02% to 0.1% per trade; a 2 ATR target capped just under the 10- or 20-day high changed the return by under 0.02% on dips (the prior high is almost never closer than 2 ATR after a dip), and about +0.01% on random stock-days.
- **A more balanced fixed pair:** 2 ATR stop / 2 ATR target (reward equals risk) beat 2 / 1 on all three sets (+0.034%, +0.043% and +0.001% per trade), with the target reached about 21% of the time instead of 54%.

### Which dips are better? (ml_select.py, 2026-11-06)

Quintile analysis of 5-day net returns among dip entries (RSI2 < 10 above the 200-day average): 7,270 trades while SPY was down 1.5% in 5 days, and 25,492 in any market. 12 characteristics on 2 sets is 24 comparisons, so about one 95% result is expected by chance; read the pattern, not single cells.

- **Leaders that pull back do better.** The best fifth by 63-day return before the dip beat the worst fifth by +0.94% per trade under stress (95% interval +0.34 to +1.69) and +0.35% in any market (+0.03 to +0.70). Strong 12-1 month momentum (+0.78% and +0.46%) and a wider cushion above the 200-day average (+0.70% and +0.34%, intervals above zero) point the same way. After removing each day's average dip the effects shrink to about half for momentum and the 200-day cushion and to about zero for 63-day return (+0.10%): part of it is which days the signals fire.
- **Deeper dips and more volatile stocks bounced more.** Deepest fifth by 3-day drop: +0.6% to +0.7% over the shallowest in both sets (interval excludes zero in any market). Highest fifth by ATR% of price: +0.57% in any market (interval above zero), +0.72% under stress (interval spans zero).
- **No separation from:** volume surge, gap on the signal day, the day's range, RSI(2) level, and whether the drop was the stock's own or its sector's or market's.
- **Consistency by year is mixed** for every characteristic (several flip sign in 2024 or 2025). Treat these as leads to confirm on live picks, not rules.

### Stock-selection factors for any entry (ml_factors.py, 2026-11-06)

Daily cross-sectional rank IC of 21 stock-level factors (momentum, reversal, trend, volatility, size proxy, volume, ADX, RSI, sector momentum, stock vs sector, a gap-on-volume earnings-style event proxy) against the next 5, 10 and 21 trading days of net returns; 540 point-in-time S&P 500 stocks, 2022-11 to 2026-11, all stock-days, not just dips.

- **No factor shows reliable skill.** Every IC is within +-0.034 and every t-statistic (non-overlapping dates) is under 1.7. The largest: ATR % of price (+0.034 at 21 days), distance above the 52-week low (+0.029), dollar-volume size proxy (+0.027), 12-1 month momentum (+0.023). All are the high-beta, large-cap tilt of a rising market rather than stock-picking skill, and each is positive in only 3 or 4 of 5 years.
- **Short-term reversal, trend and earnings-style gaps carried nothing:** 1-, 5- and 21-day returns, distance above the 50- and 200-day averages, sector momentum, and the gap-on-volume event proxy all had |IC| under 0.012 (except momentum above).
- **The sample is too short to find a small edge.** A true IC of 0.02 would give about t = 1.4 at a 21-day horizon over four years (about 50 non-overlapping periods). Longer history (10 to 20 years across several market regimes) and fundamental or earnings data are needed to test stock-selection factors properly.

### IBD / CAN SLIM checklist, price-based parts (ibd_test.py, 2026-11-06)

Point-in-time S&P 500, 2022-11 to 2026-11, next-open entries, 0.1% cost per side, one position per stock. Tested: L (IBD-style relative-strength rating 80+, weighted 12-month performance ranked 1 to 99 among the universe), N (stage-2 uptrend: close above the 50-, 150- and 200-day averages in order and within 15% of the 52-week high), S and a base breakout (close over the 20-day high, within 5% of it, volume 1.4x the 50-day average, 25-day base no deeper than 20%) and M (SPY above its 50- and 200-day averages with the 50-day rising). Not testable here: C and A (earnings growth) and I (institutional sponsorship), which need fundamentals data. IBD sell rules: stop 7.5% under the buy, take profit at +20%, sell on a close under the 50-day average, 60-day limit.

- **Leaders did better than random stocks, over weeks, with the exits that let winners run.** Stop 7.5%, sell under the 50-day, no profit target: any stock-day +0.12% per trade (6.6 days held); RS 80+ +0.57% (12.4 days; 95% interval of the gain +0.08 to +0.83); stage-2 leaders near their highs +0.85% (20.8 days; +0.05 to +1.56). Win rates of 29% to 40%, average winner +12.8% against average loser -4.1%. Positive in 2023, 2024, 2025 and 2026; 2022 was negative on 122 trades.
- **With IBD's +20% profit target the edge shrinks** (stage-2 leaders +0.46%, interval +0.00 to +0.77): the target cuts the winners that carry the result.
- **The classic base breakout on volume added nothing** over the leader filter (+0.37%, interval -0.66 to +1.23, 739 trades, negative in 2025 and 2026).
- **The market-direction filter (M) did not help in this sample:** it lowered the average (stage-2 leaders +0.60% with it, +0.85% without) and the interval spans zero.
- **As a 5 to 20 day swing it fails:** with a 20-day limit, stop 7.5% and +10% target, leaders (+0.41%) and stage-2 leaders (+0.21%) did no better than any stock (+0.44%).
- **Size of the gain:** about +0.04% per day held for stage-2 leaders against +0.02% for any stock, in a period when the S&P 500 returned roughly 17% a year. It is a modest tilt toward leaders, not a stand-alone edge.

### How long to hold (ml_horizon.py, 2026-11-06)

Stop 2 ATR, target 1 ATR, time exit at the close of day N, N from 1 to 10, same entries and costs as above. Stressed dips (7,270 trades): max hold 1 day -0.06% per trade; 2 days +0.20% (1.9 days held on average); 3 days +0.30% (2.5); 4 days +0.41% (3.1); 5 days +0.46% (3.5); 7 days +0.52% (4.1); 10 days +0.55% (4.6). Return per day held peaks at 4 to 5 days (+0.135% per day) and falls at 2 to 3 days (+0.11%) and at 10 days (+0.12%). A one-day hold loses on every set, because the 0.2% round-trip cost and the noise swamp the move. Across all dips and random stock-days the same shape holds at lower levels. A 5-day limit already ends trades early on average, because the 1 ATR target is reached about half the time, usually in 2 or 3 days (3.5 days held on average).

### Longer holds: 10 to 60 days (ml_longhold.py, 2026-11-06)

Stops and targets in daily ATRs, time exit at the close of day N, 5 to 60 days, on stressed dips (7,678 trades), all dips (24,484) and any stock-day (94,911, every 5th day). Overlapping signals in one stock are kept. Over the same period the S&P 500 returned about +0.036% per day (about 9% a year, including the 2022 decline).

- **The same 2 ATR / 1 ATR levels with a longer limit earn more per trade at about the same return per day.** Stressed dips: 5 days +0.44% per trade (65% wins, 3.4 days held, +0.127% per day); 10 days +0.55% (71% wins, 4.6 days, +0.119% per day); 20 days +0.60% (75% wins, 5.1 days, +0.119% per day); beyond 20 days nothing changes. Cost: the share stopped out rises from 13% to 20% (10 days) and 24% (20 days), and the average loser grows from -3.2% to -4.5% and -5.5%, because slow trades that drift down now run to the stop instead of being closed small at day 5.
- **Holds of 40 to 60 days earn the most per trade but mostly from market drift.** Stop 3 ATR with no target: stressed dips +0.83% at 10 days, +1.40% at 20, +2.14% at 40, +2.52% at 60 (44% wins, average loser -7.6%); any stock-day with the same exit +0.21%, +0.58%, +1.12%, +1.48%. The dip advantage over any stock shrinks from +0.55% (2 / 1 ATR, 20 days) to about +1.0% over 40 more days, and return per day held falls from +0.12% to +0.06%.
- **A trailing stop gives most of the gain with smaller losers.** Trail 3 ATR, no target: stressed dips +1.36% at 20 days, +1.59% at 40 (44% wins, average loser -5.1%, 78% of trades ending on the trail); trail 2 ATR +1.13% at 20 days with a -3.7% average loser, but a 44% win rate.
- **Consistency by year:** the stressed-dip results with 2 / 1 ATR levels are positive in each of 2022 to 2026 (+0.1% to +1.4% at 20 days). The long no-target holds are volatile (2022 and 2023 near zero or negative in places, 2024 and 2026 strong) and depend on a rising market.

### Support-based stops (ml_support.py, 2026-11-06)

Support found from the chart at the signal close: the nearest confirmed swing low (lowest of 3 bars each side, within 120 days) at least 1 ATR below the close; a touch cluster (two or more swing lows within half an ATR of each other); the 50- and 200-day averages when 1 ATR or more below. Stop = support - 0.25 ATR, never closer than 1 ATR. Three ways to act on it: a touch (intraday) stop, a close breakdown (the day CLOSES under the level and the exit is the next open), and a skip filter (no trade when the support is more than 3 ATR below the entry). 1 ATR target, 10-day limit, next-open entries, 0.2% costs. Stressed dips 7,791 trades, all dips 26,125, any stock-day 99,986 (every 5th day). Controls: ATR stops with the same close-breakdown exit, and a placebo that hands the stops' distances to the wrong trades.

- **The location of the stop does not matter; the exit rule and the trade filter do.** Placing the stop at the chart's support instead of at a distance chosen without reference to the chart (placebo, same distances shuffled across trades) changed the average by only +0.00% to +0.02% per trade in the always-trade versions on every set. Stops at swing lows lost nothing and gained nothing against a 2 ATR stop on a touch basis (+0.013% stressed dips).
- **Acting on a CLOSE under the level helps, with any stop.** A 2 ATR stop on a close basis (exit at the next open) beat the same stop on a touch basis by +0.06% (stressed dips), +0.06% (all dips) and +0.04% (any stock-day), and cut stop-outs from 20.5% to 14.8% on stressed dips. The cost is a worse tail: the average of the worst 5% trades goes from -9.0% to -10.6%, because the exit fills at the next open after the breakdown.
- **The skip filter is the real chart signal.** Taking a trade only when a support cluster sits within 3 ATR below it, with the close-breakdown exit, averaged +0.67% on stressed dips (3,800 trades, 49% of signals) against +0.52% for the current 2 ATR touch stop and +0.60% for the placebo; +0.18% on all dips (12,350) against +0.08% and +0.12%; +0.09% on any stock-day (62,213) against -0.00% and +0.01%. The gain over the placebo is +0.07%, +0.06% and +0.08% per trade, the same sign on every set. A swing-low version showed the same direction but smaller (+0.08%, +0.02%, +0.03% over placebo).
- **What the filter does:** the average stop sits 1.9 to 2.0 ATR below the entry (4.5% to 4.8% of the price), the win rate is 66% to 73%, 15% to 20% of trades stop out, and the average loser is -4.5% to -4.9%.
- **Earlier result explained:** the N-day-low stops in ml_chart.py lost because a dip leaves the stock at a fresh low, so the lowest low is the dip itself and sat about 1 ATR below the entry. Real swing-low and cluster supports at least 1 ATR below, and a skip rule for supports that are too far, avoid that.

### Supertrend entries: which exit works? (ml_st_support.py, 2026-11-06)

Daily Supertrend(10,3) with the app's ADX gate (ADX 14 at least 20 and rising over 5 days), point-in-time S&P 500, next-open entry, 0.2% round-trip cost. FLIP = the Supertrend turns up that day (530 signals); FRESH3 = turned up within 3 days (4,248); UPTREND = Supertrend up with the ADX gate, any day, every 5th day (17,097, a control that shows what an exit rule does without a fresh signal). The 4H Supertrend the app uses to time the entry has too little history to test.

- **The short-hold levels the app uses today have no edge on Supertrend entries.** FLIP with a 2 ATR stop, 1 ATR target and 10-day limit: -0.07% per trade (65% wins, 4.8 days), negative in 2024, 2025 and 2026. A support stop on a close breakdown, with or without the skip filter, did not change that (-0.08% and +0.04%).
- **Supertrend is a trend-following entry: it only pays when it is allowed to run until the trend breaks.** Exit when a day closes under the Supertrend line (fill at the next open), no target, 60-day limit: FLIP +1.61% per trade (503 trades, 45% wins, average winner +11.3% against average loser -6.2%, 33.8 days held, +0.048% per day). By year: 2023 +3.5%, 2024 +0.7%, 2025 +1.7%, 2026 +0.5%. With a 20-day limit it is +0.54%; with 10 days or less it is negative.
- **A fresh Supertrend flip beat an ordinary Supertrend uptrend day on the same exit.** Supertrend-line exit, 60 days: FLIP +1.61% against +0.37% for UPTREND days (+1.24%); FRESH3 +0.62%. A 3 ATR stop with no target for 60 days: FLIP +1.96%, FRESH3 +0.98%, UPTREND +0.89%; random stock-days earn about +1.5% from market drift at 60 days, so that exit's edge over a random stock is small. A chandelier trail (3 ATR below the highest close) gave +1.51% for FLIP.
- **A support filter does not help Supertrend.** Supertrend-line exit plus "skip if no support cluster within 3 ATR": FLIP +1.43% on 265 trades against +1.61% on 503 without it.
- **Caveats:** about 500 FLIP trades over four years, with a standard error near 0.5% per trade, mostly in a rising market (the S&P 500 returned about 9% a year over the whole period including 2022). Return per day held (+0.048%) is higher than the market's (+0.036%) but not by much.

### Early-warning exits on Supertrend entries (ml_st_exits.py, 2026-11-06)

Daily Supertrend flip with the ADX gate (FLIP, 525 signals) and a flip within 3 days (FRESH3, 4,223), no time cap, exit when a day closes under the Supertrend line at the next open, plus one extra "the trend may turn down" exit at a time.

- **Every early-warning exit lowered the average return; the Supertrend line alone was best.** FLIP: line only +1.76% per trade (44% wins, 37.5 days held, average winner +12.0%, average loser -6.3%); plus close under the 50-day average +0.66%; under the 20-day average -0.03%; two closes under the 10-day average +0.02%; ADX falling under 20 +0.56%; ADX down 25% from its peak +0.41%; close 3 ATR under the highest close +1.46%; 2 ATR under the highest close +0.63%; SPY closing under its 50-day average +0.05%; giving back half the peak gain +0.91% (the only one that raised the win rate, to 62%). FRESH3 ranks the same way (line only +0.88%, the others -0.24% to +0.54%).
- **Why:** the early exits shrink the average loser (-4% instead of -6%) and the give-back from the peak, but they cut the winners by more, and re-entering after a false alarm is not modelled.
- **Use in the app:** exit on a completed daily close under the Supertrend line; show the other signs (4-hour turn down, ADX under 20, price under the 20-day average) as warnings only.

### Does an older setup still work if price is near its buy point? (ml_st_age.py, 2026-11-06)

27,179 days on which the daily Supertrend was up with the ADX gate, up to 30 days after the flip (every second day), entered at the next open, exit when a day closes under the line, no time cap. The distance is from the original buy point (the open after the flip), in daily ATRs.

- **Closeness to the buy point mattered more than age.** By distance: within 0.5 ATR over the buy point +1.25% per trade (1,901 days); pulled back under it +0.93% to +1.29%; 0.5 to 2 ATR over +0.63%; 2+ ATR over +0.71%. By age: day of the flip +2.44% (248), 1 to 3 days +0.72%, 4 to 10 days +1.04%, 11 to 30 days +0.60%.
- **Older but still near is almost as good as a fresh flip.** Within 0.5 ATR over the buy point: flip day +1.78%, 1 to 3 days +0.97%, 4 to 10 days +1.50% (907), 11 to 30 days +0.90% (465). One to ten days old and near versus the flip day, by year: 2023 +2.45% vs +5.70%, 2024 +0.12% vs +1.15%, 2025 +0.99% vs +2.23%, 2026 +2.21% vs +1.21%: positive every year, usually lower than a fresh flip.
- **Not perfectly monotonic:** setups 4 to 10 days old that were already 2+ ATR over still earned +1.30% (2,527), so "extended" is a weaker warning than it looks; and the day-of-flip bucket has only 248 days.
- **Rule now in the app:** a setup stays on the main list while its price is near the buy point and the daily trend and ADX gates hold. It moves to Recent setups when the price runs more than 0.5 4-hour ATR past the signal, falls 0.75 ATR back below it, or the daily trend or strength fails. The old rule removed any setup after about a day (1 completed 4-hour bar) whatever the price did; the age limit is now 40 4-hour bars (about 20 trading days) and only stops very old signals from being listed.

### Candlestick patterns with context (backtest9.mjs, 2026-11-07)

`node backtest9.mjs`. Point-in-time S&P 500 (same data and 0.1% per side cost as above), signal at the close, entry at the next open, one open trade per stock per rule. Long: bullish engulfing, hammer, morning star, three white soldiers. Short: bearish engulfing, shooting star, evening star, three black crows. Each is tested anywhere (ALONE), in a breakout/breakdown setting (BRK: close beyond the prior 20-day high or low, volume 1.4x the 50-day average, on the right side of the 200-day average) and in a pullback/bounce setting (PB: right side of the 200-day average and a 5-day move of 4% against it). Each pattern is compared with the same setting with no pattern (CONTEXT-ONLY) using a paired weekly t-statistic, and with any stock-day. Three exits: 5-day hold with no levels, 5-day with 2 ATR stop / 1 ATR target (the dip levels), 10-day with 2 ATR stop / 2 ATR target.

- **No bullish pattern beat its control.** Anywhere: edge over any stock-day within +-0.06% per trade on every exit (t under 0.5; about 14,600 trades for the combined set). In a breakout the pattern did worse than breakouts without one (-0.18% to -0.45%, t -0.6 to -1.6). After a pullback, bullish engulfing, hammer and morning star trailed the plain "pullback above the 200-day average" control (hammer -0.56% to -0.69%, t about -2). The plain pullback is simply the dip idea again: it averaged +0.15% to +0.25% with no candle at all.
- **Bearish patterns did not work as shorts.** Anywhere, they were worse than a random short (bearish engulfing -0.15% to -0.27%, t -1.8 to -3.2): stocks tend to keep rising after the "reversal" candle. After a rally in a downtrend the bearish engulfing was the worst cell (-0.95% to -1.43%, t about -2.9).
- **The one positive cluster is bearish patterns in a breakdown** (close under the 20-day low on volume, under the 200-day average): +0.6% to +0.9% over breakdowns without a pattern (t 2.0 to 2.7), mostly in the first half of the sample (second half negative on four of six rows). Absolute returns are still negative (-0.54% to -0.70% per short trade, against -0.69% to -0.81% for the control), because shorting any stock-day lost money in this rising market. Evening star (9 trades) and three black crows (22) show the biggest numbers on tiny samples.
- **Multiple comparisons:** about 100 cells were read, so a few at |t| of 2 to 2.7 are expected by chance. The only cells that repeat across exits are negative ones.
- **Decision:** no candlestick scanner. Neither side makes money, and the long side (all the app trades with this kind of signal) is at or below the control everywhere. Not tested: weekly or intraday candles, patterns at 52-week lows, or gating by market stress as the dip scan does.

### Swing setups from web write-ups (backtest10.mjs, 2026-11-07)

`node backtest10.mjs`. Long only, point-in-time S&P 500, same costs and one-open-trade-per-stock rule as above. Setups taken from published swing-trading guides: pullback to the 20 EMA in an uptrend (PB20), a tight 5-bar base near the 52-week high with a quiet-volume day, relative strength over SPY and a close over the base high (CONTRACT), a 10/20 EMA cross over a rising 50 EMA (EMAX), a bounce at the 38.2% retracement of a 15%+ rally (FIB382), and a false breakdown that closes back over the prior 10-day low (SPRING). Each is compared with its own context without the trigger, with a general uptrend control and with any stock-day, by a paired weekly t-statistic. Exits: A 5-day, 2 ATR stop, 1 ATR target; B 10-day, 2 ATR stop, 2 ATR target; C a structural stop at the setup's low (1 to 4 ATR away, otherwise the trade is skipped) with a 3R target and a 20-day limit; D a 3 ATR stop plus 3 ATR trail from the highest close, no target, 60-day limit.

- **Nothing beat its control with any exit.** Largest edges over the context control were +0.08% to +0.10% per trade (PB20, FIB382 on exits A and B; t under 1.1). Several were clearly worse: CONTRACT -0.27% to -0.41% (t -2.3 to -3.6) and EMAX -0.41% to -0.65% (t -2.4 to -4.2) on exits A, B and D. Buying the breakout of a tight base near highs, or the moving-average cross, did worse than buying any such stock on any day.
- **Trend filters hurt in this sample.** The plain uptrend control (20 EMA over 50, close over 50 and 200) averaged less than any stock-day on every exit (exit D: +0.19% against +0.74%; exit B: -0.06% against +0.09%). The window includes the 2022 decline and rotation among leaders, and the 20 over 50 filter keeps stocks that already ran.
- **Only one positive reading:** FIB382 on exit D (+0.58%, +0.39% over the uptrend control, t 1.5, positive in both halves), still under the +0.74% of any stock-day and not significant. Seven positive-looking cells out of about 60 is what chance gives.
- **Stops and targets:** the structural stop (under the setup's low, 1 to 4 ATR) with a 3R target did no better than the ATR levels (exit C: +0.02% to +0.26% per trade, win rate 36% to 43%), and it skips 40% to 50% of signals because the setup's low is under 1 ATR or over 4 ATR away. The trailing exit (D) lifted every average by letting the market drift carry it, but the controls rose by as much. The 3R target was reached on about 1 trade in 6 (win rates of 36% to 43% against 57% to 60% for the 1 ATR target in exit A).
- **Decision:** none of these are added. Not tested: the earnings momentum swing, anchored VWAP (no earnings or intraday data), double tops and bottoms and triangles with measured-move targets (round 2), and shorts.

### Earnings inside the holding window (backtest11.mjs, 2026-11-08)
Does a report inside the hold hurt? Robinhood's earnings feed only holds about the last five quarters, and it starts at a different date for each stock (median 2025-04-30), so each stock is tested only from its own first listed report onward (fetch_earnings.mjs saves the dates; a first version that started every stock on 2025-03-12 counted some missing reports as "no earnings" and was corrected). A trade is flagged when the market reaction to a report (the report day for before-open reports, the next session for after-close ones) falls inside the 5- or 10-day hold. Entry at the next open, 0.1% per side cost, no overlapping trades per stock.

- **The average return did not reliably change.** Flagged minus clear ranged from -1.4% to +0.5% depending on the entry and hold, and every date-clustered 95% interval included zero. The control (any stock-day) showed +0.03% (5-day) and -0.09% (10-day), also not different from zero.
- **The risk clearly rose.** Flagged trades had a standard deviation 1.3 to 2.1 times as large, and the worst 5% of trades were deeper: dips -10.8% against -6.4% (5-day), sharp dips -19.8% against -8.1% (5-day) and -17.8% against -11.0% (10-day).
- **Share of trades flagged:** about 7% of 5-day dips and 14% of 10-day dips and sharp dips.
- **What it means:** an earnings flag is a tail-risk control, not an edge. It does not show that skipping those trades raises the average. Small samples (31 to 142 flagged trades in the sharp and gated rows), one rising-market window, overlapping trades.
- **Not tested:** Supertrend (about 34 days held, so most trades span a report) and the pattern scan.

### Swing Exhaustion Fade: learned odds and liquidity sweep (backtest12.mjs, 2026-11-10)

`node backtest12.mjs` (output in `backtest12.out`). Idea from a TradingView script: a causal 2.5 ATR zigzag; every bar of a live down-leg is filed by retracement depth (tenths of k) and swing size (ATR); once the leg is confirmed each bar is labelled "was the low already in". Odds = smoothed hit rate (neighbouring depth bins at half weight), reported also as a Wilson lower bound. Pooled across the point-in-time S&P 500, using only legs confirmed strictly before the signal date (no lookahead); predictions start 2022-11-18 after 3,000 labels. Sweep flag = the leg's low went under the previous confirmed swing low (within 120 bars) and the close is back above it. Long only, next-open entry, 0.1% per side.

- **The odds are honest.** Predicted vs actual "low already in" by quintile: 35/35, 42/43, 45/43, 52/51, 62/61 percent (n = 12,725 setup bars).
- **They do not predict returns.** Setup bars (35-80% retrace, swing >= 2 ATR) averaged -0.06% over 5 days vs -0.02% for any stock-day. Top-third odds: -0.00% to +0.07%; bottom third: -0.05% to -0.14%; every edge over the unfiltered setup had |t| under 1. Wilson >= 0.60 (9.7% of setups) was -0.19% on the 5-day hold.
- **Overlay on the current dip entry:** no help. Above-median odds left only 66 of 1,617 dip trades and did not beat the rest (+0.17% vs +0.34%); the sweep flag (175 trades) was flat to worse (-0.51% vs +0.46% on the 10-day exit, t about 0).
- **Why:** "the low is probably in" is mostly a statement about the swing's shape, and the dip entry (RSI2 < 5, -5% in 3 days) already picks the washed-out moment; odds high enough to clear 60% are rare and mostly outside it.
- **Decision:** not added to ranking. Not tested: per-stock odds tables (too few swings per stock in four years), shorts, intraday swings.

### Swing odds as a filter on the app's own ideas (backtest13.mjs, 2026-11-10)

`node backtest13.mjs` (output in `backtest13.out`). Same learned-odds table as backtest12 but learned for both legs (down-leg: odds the low is in; up-leg: odds the high is in, flipped so high = good for a long). Applied to the three long ideas the ranking feeds the agent: Supertrend flip + ADX (n = 307), DIP (RSI2 < 10, n = 9,379) and DIP_SHARP (n = 1,422), on a 5-day hold and on 10 days with a 2 ATR stop and target. Question: does the swing score, or the sweep flag, tell the agent which ideas will lose?

- **No separation.** AUC for ranking winners above losers is 0.46 to 0.51 for the swing score and 0.49 to 0.51 for the sweep flag (0.50 = nothing). The existing features (RSI2, extension below the 20-day average) are no better, 0.49 to 0.56.
- **Rejecting the worst-scoring third** removes 27% to 35% of the worst-20% trades, which is what random removal gives (33%). The average return of kept trades moved from -0.07% to +0.13% (Supertrend, 5d) and fell from 0.42% to 0.25% (DIP_SHARP, 10d); all within noise, with the removed group's sign flipping between halves.
- **Wrong direction where it is significant.** On Supertrend flips (10d), ideas in an exhausted up-leg did better than fresh ones (+0.41% vs -0.05%, weekly t -2.7): momentum continued. DIP_SHARP with a sweep did worse (-0.44% vs +0.52%, n = 144, t -0.3).
- **Decision:** not given to the ranking agent. Caveat: this tests whether the number separates outcomes, not the model's wording; a feature with AUC near 0.50 gives the agent nothing to act on.

### Win-rate research: indicator combinations and the win-rate / profit trade-off (backtest14 to 17, 2026-11-10)

Rows = every up-trend day (daily Supertrend up, ADX >= 20 and rising; every 3rd day, plus every fresh flip), 25,947 rows and 475 fresh flips, point-in-time S&P 500, entry next open, 0.1% per side. 67 indicator conditions (trend, location, momentum, relative strength, volatility, volume, candle, SPY regime, breadth, sector). Train = before 2024-11-05, test = after. Scripts: `lib14.mjs`, `backtest14.mjs` to `backtest17.mjs`, outputs `backtest14.out` to `backtest17.out`.

- **Baselines:** fresh flips 44.6% wins, +2.14% per trade (train 50.6% / +2.85%, test 38.1% / +1.36%). All up-trend rows 36.4% wins, +0.59%. The flips' own win rate fell in the second half.
- **Single indicators:** none lifts the win rate by a stable amount. The best ones (extended 3+ ATR above the 20-day average, RSI2 > 80, RSI14 > 60) add 1 to 5 points in both halves; most flip sign between halves.
- **Exhaustive search (backtest16):** 672,641 pair / triple / quad combinations. Picked on train, the top 200 had +11.3 points of win-rate lift (current exit), +8.4 (stop 15% / target 5%) and +12.8 (stop 12% / target 10%); on the holdout the same combos averaged +1.6, -4.1 and -3.2 points. Only 3% to 4% of them stayed above baseline on the two stop/target exits. That is selection bias, not signal: no combination of these indicators reliably raises the win rate.
- **What does move win rate is the exit, and it moves profit the other way (backtest14, 15, 17).** Fresh flips, all rows:

| Exit | Win rate | Avg per trade | Note |
|---|---|---|---|
| Supertrend line only (current) | 44.6% (36.4%) | +2.14% (+0.59%) | big winners, small losers |
| Hard stop -12%, target +10% | 62.7% | +1.64% | wins up 18 pts for -0.5 pts of profit (backtest14, flips only; half-split not shown) |
| Stop -20%, target +12% | 65.9% (64.3%) | +1.85% (+1.88%) | all rows positive in both halves; flips test half -1.21% |
| Stop -20%, target +5% | 81.3% (80.9%) | +0.85% (+1.04%) | wins 74% / avg negative in the flips' test half |
| Stop -20%, target +3% or +4% | 85% to 88% | +0.42% to +0.69% (all rows +0.6% to +0.85%) | 85% is reachable, with 20% stops and tiny wins; flips test half -0.9% to -1.1% |
| Sell half at +4%, rest to the line, break-even | 67.8% (61.1%) | +0.63% (+0.30%) | flips test half -0.76% |
| Sell half at +3%, rest to break-even | 74.5% (67.5%) | +0.38% (+0.24%) | flips test half -0.85% |

- **Reading:** 85% wins is reachable only by letting losses grow (stop 15% to 20%) and capping wins at +3% to +4%; expectancy falls to under +1% per trade and turns negative in the 2024-11 to 2026-11 flips. A 60% to 65% win rate keeps roughly +1.6% to +1.9% per trade (stop 12% to 20%, target 10% to 12%) but the wide stops are a risk-sizing decision, and the flips' recent half is weaker for every variant. Break-even locks and ATR trails lowered win rate or profit; time stops lifted wins to 54% to 56% but cut profit to +0.2% to +0.55%.
- **Caveats:** exits were chosen on the same flips (in-sample for the flip numbers; the all-rows numbers are the larger check); overlapping rows; one mostly rising market; 475 flips give a win-rate standard error of about 2.3 points.

### Tight stops: high win rate with a small stop (backtest18.mjs, 2026-11-10)

Owner constraint: keep the stop small too. 117,846 member stock-days (every 4th day, any trend state), 10-day hold, stop 1 to 2 ATR (average ATR is 2.6% of price, so 2 ATR is about 5.2%), target 0.5 to 1 ATR, entry next open, 0.1% per side. 79 conditions (67 trend / momentum / volume / regime ones plus dip and market-stress ones), all singles, pairs and triples (82,239 combos); chosen on train (< 2024-11-05), judged on test.

- **Baseline by geometry alone:** stop 2 ATR / target 0.5 ATR wins 79% to 81% but averages 0.00% (train) and -0.06% (test). The win rate comes from the tiny target, not from the entry, and costs eat the profit.
- **Picked combos fall back on the holdout:** the top 400 by train win rate went from 84.2% to 78.8% (stop 2 / target 0.5), 71.3% to 65.8% (2 / 1), 73.4% to 68.0% (1.5 / 0.75). Selection bias again.
- **One family survived:** a pullback inside an up-trend while SPY is down 1.5% or more over 5 days (e.g. ROC5 < 0 + Supertrend up + SPY 5d <= -1.5%). Stop 2 ATR / target 1 ATR: train 74.0% / +0.72%, test 70.5% / +0.36% (n 2,234); stop 1.5 / target 0.75: test 72.7% / +0.22%. This is the market-stress dip scan the app already runs.
- **Result:** with a stop near 5%, about 70% to 73% wins at +0.2% to +0.4% per trade is the robust ceiling here. 78% to 80% is reachable but earns about zero. 85% with profit was not found, and nothing here reaches the +1.7% per trade of the Supertrend book.

### IBD-style sell rules (backtest19.mjs, 2026-11-10)

The investors.com "taking profits" page could not be opened from here (fetch and the in-app browser both blocked), so the rules tested come from background knowledge of IBD's method: cut losses at 7% to 8%, sell at +20% to +25%, and the 8-week rule (a +20% gain within 3 weeks of the buy point means hold at least 8 weeks). Fresh flips (475) and all up-trend rows; entry next open, 0.1% per side.

- **Win rate did not move:** 38.5% to 44.6% on the flips (current exit 44.6%). A 7% to 8% stop with no line exit costs wins at -7% and ties at -8%.
- **Profit:** +2.21% to +2.80% per trade full-sample (current +2.14%), but the 2024-11 to 2026-11 half fell to -0.5% to +0.3% (first half +4.0% to +5.8%). Stop -8% with the Supertrend line instead of the +20% to +25% target: +1.89%, test half +1.09%.
- **8-week rule:** adds +0.0 to +0.12 points to the average and changes no win rate; not distinguishable from noise.
- **Decision:** no change. The numbers above are from the rules as I understand them; if the page's exact rules differ, paste its text and re-test.

### Owner's levels: stop 3% to 5%, target +10% to +15% (backtest20.mjs, 2026-11-10)

Pure stop and target (no Supertrend-line exit), 60 or 120 day cap, fresh flips (475) and all up-trend rows (25.9k), 0.1% per side.

- **Win rate falls, not rises:** flips 22.9% to 41.5% (stop 3% to 5%), against 44.6% today. Break-even win rate for these levels is 17% to 33%, so they are profitable on paper, but only by +0.5% to +1.25% per trade (today +2.14%), and the 2024-11 to 2026-11 half is negative on every cell (-0.1% to -0.8%).
- **Why:** the average daily range is about 2.6% of price, so a 3% to 5% stop is hit by ordinary noise before a +10% move happens. Wider stops did better on every cell (5% beat 4% beat 3%).
- **Decision:** this payoff shape does not give a high win rate or more profit with these entries.

### Pullback to rising support with a structural stop, plus filtering (backtest21.mjs, 2026-11-10)

Entry: close above the 50-day average with the 50 above the 200, a rising 20-day EMA, price dipped to the EMA (low within 0.5% of it) and closed back above it. Stop: just under the lowest low of the last 5 days (average 2.5% below entry, capped at 5%). Targets 1R, 1.5R, 2R, +3%, +5%; 15-day cap; 12,364 triggers; 0.1% per side. Then the owner's filtering idea: all single, pair and triple conditions (59,711 combos), picked on train (< 2024-11-05) and judged on test.

- **Unfiltered the entry has no edge:** 1R target wins 51.8% (train) and 49.7% (test) with -0.08% and -0.17% per trade; other targets win 34% to 45% and average -0.2% on test. A close structural stop is hit too often.
- **Filtering lifts win rate a little on the holdout but not profit.** Top-300 combos by train win rate: +3% target test win 51.9% vs 44.3% baseline, 1R 50.2% vs 49.7%; their test average return stays negative (-0.15% to -0.31%). The best individual combos (e.g. RSI2 > 80 + close within 3 ATR of the Supertrend line + ROC20 > 0) win 52% on test at -0.18% per trade.
- **Decision:** not a usable entry. Across every search in this series the only profitable high-win setup remains the market-stress pullback (about 70% wins at +0.2% to +0.4%, tight stop).

### The stress-dip book: earnings flag and regime sizing (backtest22.mjs, 2026-11-10)

Three market-stress pullback definitions, each with SPY down 1.5% or more over 5 days: B1 5-day pullback + Supertrend up, B2 RSI2 < 10 above the 200-day average, B3 5-day pullback above the 50-day. 10-day hold, point-in-time S&P 500, one position per stock, 0.1% per side. Exits: stop 2 ATR (avg 5.2% of price) / target 1 ATR, and stop 1.5 ATR (avg 3.9%) / target 0.75 ATR.

- **The book is stable across halves:** 71% to 75% wins, +0.37% to +0.56% per trade (about 7,000 trades for B1/B3, 4,100 for B2). Test half is as good as train (B1: 71.9% / +0.52% vs 71.1% / +0.43%). Typical loss -4.0% to -4.7%, typical win +1.9% to +2.6%.
- **[RETRACTED, see the correction below] Earnings in the hold looked like the one filter that worked:** with a report inside the hold the trade wins 51% to 56% and averages -0.8% to -1.7% (n 52 to 156); without one it wins 74% to 81% and averages +0.4% to +1.3%. Best case, B2 without earnings: 78.1% wins / +1.27% (stop 2 ATR, target 1 ATR), 80.5% / +0.90% (stop 1.5 ATR, about 4% of price, target 0.75 ATR).
- **Caveat on the earnings result:** Robinhood's earnings history covers only about the last five quarters, so this is 2025 to 2026 (about 1,100 to 2,400 covered trades per variant, 52 to 156 flagged) in one mostly rising market. Direction is the same in every variant; the size is uncertain.
- **Regime sizing did not help:** the drop depth is not monotonic (SPY 5d below -4% wins less: 64% to 71% vs 71% to 76%), SPY below its 200-day average helps B1 and B3 (77% vs 71%) but not B2, and weighting trades 1x / 1.5x / 2x by drop depth moved the average by 0.00 to 0.02 points. Sizing cannot change win rate anyway.
- **Clustering risk:** only 142 signal days in four years with 30 to 50 trades each, all falling with the market. Equal-weight baskets averaged +0.20% to +0.44% per signal day and were positive on 55% to 64% of days, so a trade-level 75% win rate is not 75% of days.
- **Decision (revised below):** the earnings exclusion does not hold up; the book itself (71% to 75% wins) is unchanged; no regime sizing.

### Supertrend + support/resistance (backtest23.mjs, 2026-11-10)

Owner's hypothesis: Supertrend direction plus support and resistance can reach ~85% wins. Setup: Supertrend up; price within 0.5 or 1 ATR above a support, which is either a clustered pivot-low level (3-bar fractals, known 3 bars later, 1 to 3 touches, 120-bar look-back) or the Supertrend line itself; optional bounce candle (green close, low within 0.3 ATR of the support); optional fresh Supertrend (age <= 10 days). Stop 0.25 ATR under the support (average risk 1.7% to 2.5% of price, capped at 5%). Targets: next pivot-high resistance (at least 0.5 ATR away, optionally 1 or 1.5R away), or 0.25R, 0.5R, 0.75R, 1R, 1.5R, 2R. 98,415 candidate setups, 278 configurations with at least 200 trades, 15-day cap, one trade per stock per week, 0.1% per side.

- **Win rate follows the target distance, not the setup.** 1R target about 50% to 53%; 0.75R about 60%; 0.5R about 65% to 69%; 0.25R about 71% to 75%. That is roughly stop / (stop + target), what a random walk gives.
- **Profit is about zero everywhere:** the best 1R to 2R cells average +0.0% to +0.21% (win 37% to 53%), the 0.25R and 0.5R cells -0.27% to +0.01%. Gross of the 0.2% round-trip cost the 0.25R cells are about -0.03%: no edge before costs either.
- **Resistance as the target did not help:** 40% to 52% wins at +0.0% to +0.1%.
- **The 85% level is not on the table:** the highest win rate in any cell was 74.6% (target 0.25R, average -0.23% per trade, both halves negative).
- **What the idea is good for:** placing a stop close (2% to 2.5%) under a Supertrend line or support, not for lifting the win rate.

### Correction: the earnings flag in backtest22 was biased; earnings proximity tests (backtest22b.mjs, backtest24.mjs, 2026-11-10)

backtest22 flagged a trade when a report fell between entry and the ACTUAL exit day. Trades that win fast (target hit on day 1 to 3) exit early and so rarely span a report, while slow or stopped trades do, so the "report inside the hold" group was filled with slower trades and its low win rate was partly an artefact. The tradable test uses only what is known at entry: a report inside the maximum hold window (10 days for the dip book).

- **Dip book, corrected (backtest22b.mjs):** report inside the 10-day window vs none: B1 75.4% vs 72.0% wins (+0.58% vs +0.55%), B3 74.7% vs 73.2%, B2 75.1% vs 76.7% (+0.47% vs +1.19%); at the 1.5 ATR stop 77.7% to 80.3% vs 74.8% to 79.0%. No consistent win-rate gain from excluding them; flagged trades have somewhat deeper average losses (-5.3% to -8.6% vs -4.6% to -5.1%). The "74% to 81% wins when earnings are excluded" claim is withdrawn.
- **Supertrend ideas (backtest24.mjs):** by trading days from entry to the next report (5 buckets, 7,559 covered Supertrend-up days and 149 fresh flips, 2025-04 to 2026-05 only), win rate is 37% to 40% in every bucket and the average return 1.3% to 2.3% with no pattern; skipping entries with a report within 5 to 20 days changes win rate by under 1 point. The raw "report inside the hold" split on Supertrend (58% vs 19% wins) is the same artefact in the opposite direction: long holds are the winners and long holds span reports.
- **Decision:** no earnings filter for either book. Backtest11 (fixed 5 and 10 day horizon, no exit-day dependence) is unaffected: earnings remain a tail-risk flag only.

### Volume x patterns x Supertrend (backtest25.mjs, 2026-11-10)

Base: every daily Supertrend flip up with no ADX gate (5,971 flips; train 3,316, test 2,655; current exit: 40% wins, +1.34%; train 43.5% / +1.72%, test 35.1% / +0.87%). 30 features: 12 volume (flip-day relative volume 1.5x and 2x, 3-day surge, rising or dried-up participation, up/down volume ratio, OBV, dollar volume, volume high, power bar, accumulation), 14 pattern (tight base, 20 and 50 day breakouts, bull flag, engulfing, hammer, inside day, NR7, cup-like, double bottom, higher low, near 52-week high, gap up) and 5 Supertrend context (ADX, 200-day average, SPY regime, relative strength). Each alone, then all singles, pairs and triples (3,345 qualifying combos) picked on train and judged on test, with a permutation null (outcomes shuffled among the same trades, 30 repeats).

- **Volume does not carry over.** Flip-day volume >= 2x average: train 54% wins (+10 pts), test 30% (-5 pts). Same shape for 1.5x, the 3-day surge, power bars and volume highs: they look good in 2022 to 2024 and fail in 2024 to 2026. OBV, accumulation and up/down volume ratio: within 1 to 3 points of baseline either way.
- **Patterns:** tight base, bull flag, near-52-week-high and double bottom are at or below baseline; breakout of 50 days (+1 to +2 pts), engulfing, hammer, inside day, NR7 within noise. Cup-like (15% to 35% dip, back within 8%: 779 flips) and gap-up flip days lift AVERAGE return in both halves (cup-like +4.05% vs +0.94%; gap-up +2.70% vs +0.75%) with +3 to +5 points of win rate; these are profit lifts from a few big winners, not win-rate fixes, and were not tested against a null.
- **Combinations:** the top 50 combos by train win rate average 66.7% on train and 27.1% on test (baseline 35.1%). The same search on shuffled outcomes reaches 52.9% on train (47% to 59%), so the real in-sample structure is larger than chance, but it reverses out of sample: a regime effect, not a stable edge. Combos gaining >= 8 points on both halves: 13 real vs a median of 14 under the null (range 1 to 56). No combination is distinguishable from chance.
- **The one consistent factor is the market regime:** flips when SPY is below its 200-day average: 630 flips, 53% wins, +6.69% (train 47% / +3.1%, test 57% / +9.5%); flips with SPY above it: 38% / +0.71% (train 43% / +1.6%, test 32% / -0.46%). By year (SPY below): 2023 n 244 +3.7%, 2025 n 318 +8.5%, 2026 n 38 +18%, 2022 n 30 -1.7%. Caveat: these cluster in two or three market episodes (2023 and the 2025 tariff selloff and rebound), so the effective sample is a handful of independent events. It is consistent with the stress-dip result: the best entries come out of market weakness.
- **Reading:** in a rising market since 2024-11 the Supertrend flip earns about nothing (32% wins, -0.46%); the book's profit comes from flips that start in or just after corrections. Volume and patterns add no stable win rate on top.

### Regime-aware gating of the main book (backtest26.mjs, 2026-11-10)

Fresh daily Supertrend flips split by SPY's state at the signal (current exit). App-gated flips (ADX >= 20 and rising): 470, baseline 44% wins / +1.97% (train 51% / +2.85%, test 37% / +0.98%). All daily flips: 5,971, baseline 40% / +1.34%.

- **Best simple regime: SPY at least 5% below its 252-day high.** App-gated: 109 flips, 60% wins, +6.86% per trade (train 65% / +6.95%, test 47% / +6.64%), against 39% / +0.49% outside. All flips: 1,410, 45% / +3.35% vs 38% / +0.72%. SPY below its 200-day average: gated 47 flips, 55% / +9.05% vs 43% / +1.18%; all flips 630, 53% / +6.69% vs 38% / +0.71%. SPY 5-day return <= -1.5%: gated 52 flips, 52% / +7.64%.
- **Adding a +8% target inside the 200-day regime:** gated 64% wins / +2.34% (n 47), all flips 65% / +3.02%; outside the regime the same target gives 50% / +0.71% (gated) and 47% / +0.24% (all).
- **How solid it is:** the weak-market flips come from 9 (gated) or 11 (all) distinct months, dominated by 2025-04 (tariff selloff), 2023-01 and 2023-11. Month-clustered bootstrap of in-regime minus out-of-regime: all flips avg +0.84 to +10.55 pts (excludes zero), win +1 to +28 pts; app-gated flips avg -1.18 to +14.50 (includes zero) because of the small sample. Dropping the two heaviest months keeps it positive (all flips 58% / +7.6%; gated 61% / +10.2% on 23 flips). Some definitions (SPY 20-day return <= -3%, recovery zone) are not stable across halves.
- **Reading:** flips are the best trades when they start in or just after a market correction (about 23% of app-gated flips), reaching about 60% wins and +6.9% per trade; with the market near its highs they earn +0.5% at 39% wins. 60% to 65% wins is the ceiling found with this lever; 85% is not.

### Supertrend + chart patterns as the main strategy (backtest27.mjs, backtest27b.mjs, 2026-11-10)

Owner's direction: use Supertrend and patterns together as the main strategy. Causal detectors for bull flag (20%+ pole, tight flag), flat base breakout (25-bar range <= 12%, volume >= 1.3x), cup and handle, ascending triangle and double bottom; breakout close while the daily Supertrend is up (optionally with the ADX gate, or a fresh Supertrend <= 10 days old); entry next open, pattern stop (under the flag / base / handle / pivot lows, risk 1% to 8%), exit either the measured-move target (30-day cap) or the Supertrend line (120-day cap). Every trade is compared with 8 random controls: Supertrend-up days in the same month with the same stop and target distance in ATR units. 0.1% per side.

- **Win rates stay at 33% to 60%.** Target exit: flat base 54% to 60%, double bottom 53% to 55%, cup 49% to 53%, bull flag 40% to 46%, triangle 46% to 52%. Line exit: 33% to 44%. Nothing near 85%.
- **Most patterns add nothing over the matched control** (edge within about +/-3 pts of win rate and +/-0.7% of average): double bottom (-1.6 to +0.7 pts), ascending triangle, cup and handle on the plain Supertrend filter.
- **The best cells:** bull flag in a fresh Supertrend (n 769): line exit 44% wins, +5.33% per trade (train 34% / +2.37%, test 50% / +7.26%); target exit 46%, +2.64%. Flat base breakout with the ADX gate (n 164): 60% wins vs 50% for the control (+9.8 pts), +0.65% per trade. Cup and handle with the ADX gate, line exit (n 910): 42% wins, +1.65%, +4.8 pts and +0.64% over control.
- **The bull flag edge is mostly the prior surge (backtest27b):** against fresh-Supertrend days that also followed a 20%+ run-up, the flag's edge falls to +2 pts of win rate and +0.3% per trade (target exit) and +5 pts / +1.0% (line exit), against +4 to +5 pts / +1.3% to +1.4% over any fresh-Supertrend day. Same finding as the first pattern rounds.
- **Reading:** patterns on top of Supertrend change profit a little (the flag and cup raise the size of winners) but not the win rate; the strategy stays a 40% to 45% win, large-winner system. No pattern lifts it toward 85%.

### Which stocks do not produce wins? (backtest28.mjs, 2026-11-10)

All daily Supertrend flips (current exit), 527 stocks, 5,971 flips (about 11 per stock), 39.8% wins, +1.34% per trade. Live track record read from the production database on 2026-11-10 (24 settled picks only, all from the last week): Supertrend 15 settled, 11 wins, +6.85% average; losers WST -4.73%, ORLY -3.29%, EL -2.66%, ACN -1.95%; dips 9 of 9 wins, +3.87%.

- **Weakest stocks by their own history (8+ flips):** ENPH 9% wins, FMC 0%, ETSY 13%, TECH 19%, MOS 25%, CZR 27%, EG 0%, LKQ 23%, GPC 13%, OMC 8%, UPS 10%, PFE 23%. Strongest: WDC, STX, NVDA, AMD, FTNT, GLW, RCL, MU (50% to 73% wins).
- **A stock's own past win rate does not predict its future one:** 458 stocks with 4+ flips before 2024-11-05, split by earlier win rate: weakest third (25% earlier) won 33.8% later (avg -0.01%); middle (44%) 36.4% (+0.86%); strongest (66%) 35.0% (+1.32%). Average return shows slight persistence, win rate none. Do not blacklist stocks by name.
- **What is consistent is the type of stock.** Volatility (daily ATR % of price): most volatile third 44% wins, +3.57% (train 49% / +3.38%, test 41% / +3.74%); calmest third 37%, +0.10% (test 32%, -1.23%). Sector: Information Technology 45% / +5.40% (test +8.86%), Industrials 44% / +2.26%; Health Care, Consumer Staples, Real Estate, Materials, Utilities 35% to 38% with about 0% to +0.4% (test half negative for most). The "?" group (former index members with no sector in the current list) is the worst: 31%, -2.75%.
- **Reading:** the Supertrend flip works on volatile growth names (tech, industrials, high ATR) and does not produce wins on calm defensive names; individual stocks are not stable enough to exclude by name.

### Why do some flips lose and others win? (backtest30.mjs, 2026-11-10)

All 5,971 daily Supertrend flips (2,374 winners averaging +12.5%, 3,597 losers averaging -6.0%) and the 470 app-gated ones, compared on 18 things known at entry (volatility, ADX, trendiness, prior flips, stop distance, momentum, relative strength, volume, gap, liquidity, SPY state). AUC of each feature for winner vs loser, early and late half (0.50 = no information).

- **Almost nothing at entry separates winners from losers.** Every AUC is between 0.46 and 0.59. The only differences that kept the same direction in both halves: stock volatility (ATR 2.6% winners vs 2.4% losers; top third 44% wins / +3.58% vs 37% / +0.1%), a wider stop distance (the same thing), a lower prior 60-day return (low third 43% wins vs 38%), and, on app-gated flips, the market being further below its high (top third 55% wins / +4.62% vs 38% to 39%) and a higher 40-day efficiency ratio (trendier stock: 49% wins / +4.02% vs 41%).
- **Anatomy of the 3,597 losers:** held 22 days on average (winners 59); average worst dip -7.8%. 35% first reached +5% above entry and 8% reached +10% before turning down; 32% never rose 2%; 21% were out inside 10 days. Winners: 17% first dipped more than 5% below entry; best run averaged +23.5%.
- **Stocks with no wins and 3+ flips (8):** FMC, VFC, WHR, SEDG, AAP (former index members, long-term decliners), EG, COIN, WDAY. They average higher volatility (ATR 3.5% vs 2.5%) and more flips in the prior year (4.2 vs 3.3). Per-stock win rate correlates -0.31 with flips per year, but at trade level the prior flip count has AUC 0.50, so choppiness is not a usable entry signal.
- **Reading:** losing flips are mostly trends that failed or reversed after a start, not something visible at entry; a third give back a 5%+ gain first. The strongest context is the market (corrections) and the stock's trendiness and volatility; structural decliners (stocks later removed from the index) lose repeatedly.

### Which indicators showed a flip was a loser? (backtest31.mjs, 2026-11-10)

All 5,971 daily flips (60% end as losses). 36 warning flags (RSI, MACD, stochastic, CCI, MFI, CMF, OBV, Aroon, Bollinger, ADX / DI, moving averages, distance from the Supertrend line, down closes, down-day volume, lagging SPY) checked at entry and after 3, 5 and 10 sessions in the trade, among trades still open. For each flag: the share that ended as a loss, and the "sell-now gain" (selling at that close instead of holding to the Supertrend line exit).

- **At entry nothing warns:** the best flags (stochastic %K > 80, Bollinger %B > 0.95, ADX < 20) move the loss rate from about 56% to 61%; none points the same way in both halves.
- **After entry the losers show themselves, strongly.** Share ending as a loss when flagged vs not. Day 3: close within 1 ATR of the Supertrend line 87% vs 59% (4% of trades), close under the 10-day average 79% vs 57%, RSI14 < 50 77% vs 58%, MACD histogram falling 72% vs 55%. Day 5: RSI14 < 40 94% vs 59% (2% of trades), close under the 20-day EMA 80% vs 55%, close under the flip-day low 78% vs 53%. Day 10: close within 1 ATR of the line 84% vs 50%, RSI14 < 50 83% vs 47%, Bollinger %B < 0.5 84% vs 48%, -DI above +DI 80% vs 47%.
- **But selling when they fire does not pay:** the sell-now gain is negative for every flag at every checkpoint (about -0.5% to -1.2% per flagged trade; 0 of about 104 flags positive in both halves). Flagged trades that finish as losses lose about the same as selling would, and the minority that recover into large winners (the +12% average win) more than pay for the rest. This is why every weakness exit tested earlier lowered profit.
- **Reading:** the indicators describe a trade that is already failing; they are not a reason to leave it, and none predicts a loser before the trade starts.

### What if every exit became a 5% to 10% profit point? (backtest32.mjs, 2026-11-10)

Current exits against profit points of +5%, +7.5%, +10% and scale-outs, for the Supertrend flips (app-gated 470 trades; all 5,971) and the stress-dip scan (RSI2 < 10 above the 200-day average with SPY down 1.5% over 5 days: 4,115 trades; sharp dips 666). Stops unchanged (Supertrend line, or 2 ATR for dips); next-open entry, 0.1% per side. Early / late = before / after 2024-11-05.

- **Supertrend, app-gated flips (current: 44.0% wins, +1.97% per trade, 39 days):** sell all at +5%: 63.0% wins, +0.50% (late half -0.51%); at +7.5%: 51.9%, +0.73%; at +10%: 46.6%, +0.83%; half at +5% and the rest at +10%: 57.4%, +0.67%; half at +5% and the rest on the line: 56.6%, +1.23% (late +0.23%); half at +10%, rest on the line: 46.4%, +1.40%. All 5,971 flips (current 39.8%, +1.34%): the same ordering, every sell-all variant lower than the current average and negative in the late half for +5%, +7.5% and +10%.
- **Stress dips (current stop 2 ATR, target 1 ATR, 10 days: 71.4% wins, +0.57%; sharp dips 72.7%, +0.92%):** sell all at +5%: 57.6%, +0.58% (sharp 62.2%, +0.85%); at +10%: 53.3%, +0.69% (sharp 56.3%, +1.18%). With a 20-day cap: +10% averages +1.11% (sharp +1.62%) against +0.61% (sharp +0.88%) now, at 50% to 54% wins instead of 75%.
- **Reading:** converting everything to 5% to 10% lifts the win rate on Supertrend (to 47% to 63%) but cuts its profit by 58% to 75%, and makes the recent half negative; on dips it does the opposite, lowering the win rate 14 to 20 points and raising profit per trade when the hold is 20 days. The best compromise for Supertrend is half at +5% and the rest on the line (56.6% wins, +1.23%).

### After entry: can chart and volume warn of a downturn? (backtest33.mjs, 2026-11-10)

193,277 open-trade days (Supertrend still up, day 3 onward) from 5,823 daily Supertrend flips. 25 chart, volume, momentum and trend warning flags known at each close (closes under the 10 and 20-day EMA, distance to the Supertrend line, 5-day low and swing-low breaks, giving back half the gain, gap downs, wide down days, engulfing and shooting-star candles, RSI / MACD / ADX / DI turns, distribution days, high-volume down days, breakdowns on volume, OBV and RSI divergence at highs, climax volume, money flow). Targets: (a) a fall of 6% or more from that close within the next 10 sessions (base rate 22.0%; early 18.5%, late 26.2%), (b) the Supertrend exit firing within 5 sessions (base 14.6%). Train before 2024-11-05, test after.

- **Single flags barely lift the chance of a 6% drop.** Best: gap down 1% or more 31.0% (vs 21.3% without it; 13,068 days), gave back half the gain after +5% 28.0%, high-volume down day (1.5x, -1.5%) 26.0%, climax volume 24.8%, within 1 ATR of the line 24.3%, RSI14 crossing under 50 24.2%. Most others are within a point of the base rate (distribution days 21.4%, OBV divergence 20.6%, bearish engulfing 21.8%, MACD histogram cross 21.4%, 5-day low break 21.9%); two (shooting star, extended-plus-reversal candle) are below it.
- **A model of all flags and context numbers predicts a 6% drop poorly:** AUC 0.60 train, 0.571 test (distance to the line alone 0.509). On the test half the top 10% of scores had a 40.7% chance of a 6% drop (base 26.3%), the top 5% 48.4%, the top 1% 64.0%.
- **It predicts the system's own exit well, but that is just proximity to the line:** exit within 5 sessions, AUC 0.755 test, identical to distance-to-line alone (0.755). Top 10% of scores 51.6% (base 15.3%).
- **First-alert rules fire often and add nothing for a 6% drop:** volume warning (49% of trades) 23.2% after the alert (base 22.0%); swing-low or 5-day-low break (90%) 22.2%; giveback (49%) 23.1%; reversal candle (74%) 21.6%; RSI + MACD + -DI (49%) 21.8%; any two of four (81%) 22.9%. Train / test of the volume rule: 19% / 28%.
- **They do come early:** median 9 to 14 sessions before the Supertrend exit (reversal candles 23), and the price at the eventual exit is lower than the alert close in 63% to 72% of alerts, but on average it is 0.5% to 1.1% HIGHER, because the trades that keep running pay for the rest.
- **Reading:** chart and volume do not tell reliably, from a held trade, that a 6% decline is starting; what is predictable is that the trade is nearing the Supertrend exit. An exit alert can honestly say "X% of the time this setup fell 6% or more within 10 sessions, against 22% normally", but the best single signals raise that to 26% to 31%.

### Does a weakness alert help "continue or exit at the current profit"? (backtest34.mjs, backtest35.mjs, backtest36.mjs, 2026-11-10)

5,823 daily Supertrend flips, each day of each trade scored with the backtest33 warning flags. At the first day a warning rule fires while the trade is up P%, the choices are: hold to the Supertrend line (current), exit all, exit half and run the rest to the line, or keep the trade with a protective stop moved up. Net of 0.1% per side; causal (only what was known at that close).

- **Exit-on-alert loses money on average.** Trade-level average (hold 1.45%, 40.3% wins): warning (gap down / giveback / high-volume down day) while up 5%, exit all: +0.84%, 45.7% wins; exit half: +1.14%; up 3%, exit all +0.69%, 51.0% wins. Other rules (near the line, 2+ of 5 warnings) cost 0.0 to 0.2 points but also add under 2 points of win rate. In 61% to 75% of alerts exiting at that close would have beaten holding (median advantage +1.2% to +2.8%), yet the average still favours holding because of the large winners; same trade-off as every earlier exit test.
- **The alert adds nothing to a plain profit lock.** Moving the stop to breakeven only after an alert: 41% to 44% wins, +1.40% to +1.45% (about the same as holding). (backtest34.mjs also prints a "same policy on a RANDOM day" column; that control is not causal because it picks days using the whole trade, so ignore it.)
- **What does help is a rule with no alert at all: lock in a profit once the trade is up.** Stop raised to entry +1% once a close is up 3%: 61.8% wins (vs 38.7%), losses worse than -0.5% fall from 57.6% to 35.6%, average +1.17% (vs +1.45%), early / late halves +1.47% / +0.78% (wins 63% / 61%). Up 5% -> +1%: 52.4% wins, +1.29%; up 4% -> +1%: 56.3%, +1.23%; up 7% -> +1%: 45.5%, +1.36%. A stop only 0.3% to 0.5% over the entry is not useful: it ends 21% to 37% of trades as scratches around zero (backtest14's break-even test failed for this reason). Raising the lock to +2% moves wins to 53.8% to 64.4% and the average by about -0.1 points. Every cell in the grid points the same way in both halves.
- **Cost of the lock:** about 0.16 to 0.28 points of average return (-11% to -19%) for 12 to 24 points of win rate; the late half loses the same amount.
- **Reading:** chart and volume warnings do not tell a held trade when to leave (they flag dips that tend to bounce). A profit lock does tell a held trade what to do once it is in profit: keep part of the gain at almost no cost to the average.

### Replay gate for the app's profit lock (replay_profit_lock.mjs, 2026-11-10)

The worker's own `profitLockState` (imported from `worker/runtime.js`) replayed day by day over all 5,971 daily Supertrend flips (arm at a daily close 3% over the buy price, lock at the buy price +1%, hit by a later daily low): lock 61.3% wins, 36.2% losses, +1.02% per trade (early half +1.35%, late +0.60%) against hold 38.2% wins, +1.34% (early +1.72%, late +0.87%). The backtest (backtest36.mjs) gave 61.8% wins, +1.17% against hold +1.45%. The worker arms one session earlier than the backtest and covers 148 more flips, which accounts for the small difference; the cost of the lock is -0.32 points of average return here against -0.28 there. Gate passed (wins within 0.5 points; cost within 0.05 points). The app logs LOCK_ARMED and LOCK_HIT events on real holdings to compare against these numbers.

### Does rising seller volume signal the start of a downtrend? (backtest37.mjs, 2026-11-10)

The same 193,277 open-trade days as backtest33. Nine selling-volume measures: volume on down closes versus earlier down days, volume attributed to sellers by where each bar closed (volume x (high - close) / range) against 10 days earlier, sellers' share of 5-day volume, net up-minus-down volume balance and its change, three down closes in a row on rising volume, fading up-volume, and any 1.5x-volume down day. Targets: a 6%+ fall within 10 sessions (base 22.0%; train 18.5%, test 26.2%) and the Supertrend exit within 5 sessions (base 14.6%).

- **No lift for a 6% fall.** Down-day volume 30%+ above earlier down days: 20.5% (lift 0.93); sellers' volume up 30% against 10 days earlier: 21.6% (0.98); sellers above 60% of 5-day volume: 23.0% (1.06); net balance worse than before: 22.1% (1.01); three down closes on rising volume: 21.6% (0.98); a heavy selling day: 20.6% (0.93). AUCs for the continuous measures are 0.48 to 0.52 on the later half.
- **Heavy selling is, if anything, followed by bounces:** down days with rising down-volume are slightly LESS likely to precede a 6% fall (20.5% against 22.2%), in line with capitulation days that reverse.
- **It does track the system's own exit** (Supertrend exit within 5 sessions: AUC 0.60 to 0.66 for sellers' share and net balance; three rising-volume down closes 33% against 14%), but that is the price already sliding toward the line, not an advance warning of a deeper fall: among days that already closed down, or under the 10-day EMA, or within 0.5 ATR of the line, adding rising selling volume changes the chance of a 6% fall by -1.8 to +0.4 points.
- **First time it fires in a trade:** 41% to 96% of trades, and the next 10 sessions hold a 6% fall 21.9% to 22.4% of the time (base 22.0%); the eventual exit price averages 0.6% to 1.3% above the alert close.
- **Reading:** rising seller volume does not warn of a coming downtrend in these trades; it mostly marks days when price has already weakened.

### Wait for confirmation before entering? (backtest38.mjs, 2026-11-10)

Instead of buying the open after the daily Supertrend flip, enter only after a confirmation (trend still up on that day; exit unchanged: daily Supertrend line, no target). Compared on the same flips: 463 app-gated flips and 5,687 daily flips (current entry: 44.1% wins, +1.99% and 39.7%, +1.20%).

- **Waiting a fixed time:** 1 session 43.3% wins, +1.95%; 3 sessions 41.9%, +1.88% (entry 0.24% higher); 5 sessions 40.1%, +1.95% (0.53% higher); 10 sessions 39.0%, +1.76% (1.55% higher). On all flips the average falls from +1.20% to +1.13% (3 sessions), +1.09% (5) and +0.96% (10) with the win rate dropping from 39.7% to 36.7%.
- **Waiting for price to confirm:** a close above the flip day's high (63% of gated flips qualify) 43.3% wins, +1.68% (late half +0.42%); a close 2% over the flip close (44% qualify) 44.3%, +2.58% but only 44% of flips traded, giving +1.13% per flip against +1.99%; two higher closes 44.6%, +1.64% (late -0.31%); a close 4% over 41.1%, +1.92% (late -0.11%).
- **Waiting for indicators to agree** (close over the 50-day average, MACD above 0, RSI14 above 50, OBV over its average, ADX 20+ and rising, any day in the next 10 sessions): 74% of gated flips qualify, 42.2% wins, +1.61% against 44.1%, +1.99% (late +0.24%); any 4 of the 5: 42.4%, +1.54%. On all flips: 39.5%, +0.98% (late -0.01%).
- **Why it does not help:** the flips that confirm are the ones that were already running, and waiting hands the early part of the move to someone else. The same flips bought at once earned +3.4% to +6.9% (10-session, 4% and indicator-agreement groups), against +1.6% to +2.6% when entered on confirmation; the entry is 0.5% to 5.2% higher. The win rate does not rise in any variant (36.7% to 44.6%), and the expected return per flip is lower in every one (+0.5% to +1.9% against +1.2% to +2.0%).
- **Reading:** a delayed or "all indicators agree" entry costs profit without raising the win rate. The app's own entry (confirmed 4-hour flip, daily Supertrend up, daily ADX gate) is already the confirmation that tested best.

### Tight-base breakout in leaders (backtest39.mjs, 2026-11-11)

A fresh idea, tested from scratch: in a rising market (SPY and QQQ above a rising 50-day average), take stocks in the top 20% by 6-month return and above their 50- and 200-day averages, after a 20%+ run and a quiet 5 to 15 day base (range and volume shrinking, closes above the 20-day EMA), and buy the close above the base high on 1.5x volume. Stop under the base low, skipped if more than 4% away. Point-in-time S&P 500, 2022-11 to 2026-11, next-open entry, 0.1% cost per side. Four exits on the same entries: all out at +5%; half at +5% then breakeven stop and Supertrend trail; Supertrend trail only; all out at 3x the risk. Each trade is compared with 20 random same-month entries in strong stocks (and in strong stocks that had surged 20%) using the same stop distance. QQQ bars come from fetch_qqq.mjs. Nasdaq 100 stocks outside the S&P 500 are not in the data.

- **As specified it almost never fires:** 20 trades in four years. Those 20 look good (+5% exit: 60% wins, +1.52% per trade) but that is noise: t 1.6, 2024 negative, and no clear gain over random strong-stock entries (+1.22%, t 1.2).
- **Loosening the rules to get a real sample removes the result.** Stop cap 8%, 10% prior run and no volume surge gives 729 trades: +0.02% per trade at the +5% exit, +0.18% with the half exit, +0.49% trailing, all below the random strong-stock control (differences -0.34% to -0.89%).
- **No variant beat the control reliably.** Of 13 variants and 4 exits, the best difference was +1.48% (t 2.3) on 38 trades, which is within what 50-odd comparisons produce by chance; the large samples are all at or below zero.
- **The tight stop does what it should to the loss size** (average loss about -3.4% at the 4% cap) but win rate stays near 45 to 60% at +5% and 30 to 40% when trailing, so the payoff is not there.
- **Earnings:** the 8 trades with a report inside 5 sessions averaged -4.30% against +0.82% for 192 without. Too few to conclude, same direction as backtest11.
- **Decision:** not an edge. The base and breakout add nothing over simply owning a strong stock in a rising market, which matches the earlier bull-flag and IBD base-breakout results.

### Strong stocks with a Supertrend trail, 20 years (backtest40.mjs, 2026-11-11)

Follow-up to backtest39, where random entries in strong stocks with a trailing exit made +1.5% to +3% per trade in 2022 to 2026. Tested on 2006-01 to 2026-11 with Yahoo daily bars adjusted for splits and dividends (fetch_long.mjs, bars_long.json), point-in-time S&P 500 membership, next-open entry, 0.1% cost per side. Entry: top 20% by 6-month return, above the 50- and 200-day averages, daily Supertrend up, with and without the SPY and QQQ rising-market filter. Exit: a close under the Supertrend line (also tested: all out at +5%, and half at +5% then breakeven). Controls: the same exits on any index member. Portfolio test: 10 or 20 equal slots, no leverage, cash earns nothing, against SPY with dividends.

- **Per trade it is positive but the strength filter adds nothing.** Leaders in a rising market, trailing: 9,323 trades, 39.2% wins, +0.91% per trade over 36.6 days. Any stock, any market: 29,343 trades, 42.9% wins, +1.43% over 39.2 days. Strong stocks did worse than any stock on every exit.
- **As a portfolio it badly trails the index.** SPY 10.7% a year (worst drop 55%). Leaders in a rising market, trailing, 10 slots: 3.6% a year with random picks (1.3 to 5.7 over 5 runs), 5.3% taking the strongest first, worst drop 28 to 35%. Any stock, any market, 20 slots: 6.6% a year, worst drop 54%.
- **Taking profit at +5% raises the win rate and lowers the return:** 57.1% wins and 3.2% a year (all out at +5%), 55.7% and 2.8% (half out), against 36.8% and 3.6% trailing.
- **The market filter cuts the drop, not the shortfall.** It held 2008 to -2.3% (SPY -36.8%, leaders without the filter -48.1%) and halved the worst drop, but it gave up most of the rebounds (2009, 2010, 2019, 2023) and was only 71% invested.
- **Losing years per trade:** 2007, 2008, 2011, 2014, 2015, 2018, 2022. The 2022 to 2026 window in backtest39 was a favourable stretch, not an edge.
- **Bias:** 244 of 902 tickers (delisted, acquired or renamed) have no data from the source, so these numbers are if anything too high.
- **Decision:** not an edge. Daily Supertrend trailing on S&P 500 stocks earns less than holding the index, with or without a strength filter.

### What came before 5% moves, reverse-engineered (backtest41.mjs, backtest42.mjs, backtest42b.mjs, 2026-11-11)

Working backwards from the winners. Every point-in-time S&P 500 stock-day from 2006 to 2026 (1,996,832 of them, 20-year Yahoo bars through lib41.mjs, which is lib14.mjs pointed at bars_long.json) is scored as a trade: buy the next open, sell at +5%, stop at -3%, or sell at the close of day 10, 0.1% cost per side. 109 traits are measured at the signal close: the lib14 condition library plus Supertrend states (up, down, fresh flips, touching the line), chart patterns (bull flag, tight ranges, NR7, 50-day and 52-week breakouts, double bottom, higher lows, hammer, engulfing, thrust day), swing set-ups (pullbacks to the 20- and 50-day, RSI dips, plunges) and market state. Rules were searched on 2006-2016 only (greedy combinations of up to 4 traits, at least 2,000 stock-days) and checked on 2017-2026.

- **Base rate:** 24.5% of all stock-days reached +5% before -3% (27.4% in 2017-2026), and the average trade made +0.01%.
- **No single trait matters.** The best was +0.26% per trade (SPY RSI14 under 35) and it fell to +0.08% in the later half. Every trait sits between -0.45% and +0.26%.
- **What is common before winners is volatility, not a pattern.** Days that went on to +5% were more often 20%+ under the 52-week high (33.6% of winners against 23.4% of all days), had ATR of 3%+ (35.5% against 24.7%) and came with SPY under its 200-day (30.5% against 22.8%). Those traits raise the hit rate to 33 to 37% and the stop-outs with it: their average trade was -0.07% to -0.31%.
- **Chart patterns and Supertrend added nothing or lost:** bull flag 30.9% hits, -0.13%; close over the 50-day high 17.4%, -0.16%; 52-week-high breakout 15.2%, -0.13%; thrust day -0.27%; double bottom -0.01%; hammer -0.07%; engulfing -0.02%; fresh Supertrend flip up 23.5%, -0.00%; Supertrend up +0.02%.
- **Combinations found on 2006-2016 mostly vanished afterwards.** Of the 15 best by average profit (+1.05% to +1.53% in the search half), 14 made between -0.54% and +0.28% later.
- **A few rebound rules held in both halves per trade:** a panic dip in a bear market (RSI2 under 10, quiet volume, SPY ATR 2%+ and under its 200-day) 51.9% wins, +0.88% (+0.73% then +1.04%); with a +9% target and -3% stop 42.6% wins, +1.57%, 11 of 12 years positive. Stocks 40%+ under the high but up over 6 months, above the 100-day: 46.6%, +0.54%.
- **None of them survives as a portfolio** (10 equal slots, random pick, SPY 10.7% a year): the panic dip made +0.2% a year (+1.0% with the +9% target) with a 50% worst drop; the rebound rules -1.8% to +1.8%.
- **Why (backtest42b):** the panic-dip profit sits in a handful of dates. 4,331 stock-days fall on 352 dates; the best 10 dates supply more than the whole profit (4,194 of 3,817 points), led by 2018-12-24 (328 stocks, +4.2%) and three sessions around Thanksgiving 2011. Counting each date once the average is +0.32%, and on the 244 dates with under 10 qualifying stocks it is +0.16% per trade. Two of the top dates are holiday half-sessions, where "quiet volume" is the calendar, not a signal. A fixed number of slots cannot load up on those few dates and spends the rest of a bear market being stopped out.
- **Decision:** no strategy comes out of this. On daily bars for S&P 500 stocks, nothing visible on the chart before the move separates the 5% winners from the rest once the stop is counted.

### Chart patterns, a wider indicator set and the Atrox consensus script, daily and weekly (backtest43.mjs, patterns43.mjs, 2026-11-11)

20-year point-in-time S&P 500 (lib41.mjs), 1,935,754 stock-days, signals on a close, entry next daily open, 0.1% cost per side. 42 long signals on daily bars and the same 42 on weekly bars, plus 6 pivot-based bullish patterns on each (the round2.mjs detectors, lifted into patterns43.mjs: double bottom, inverse head and shoulders, ascending and symmetrical triangle, falling wedge, bull flag). Indicators not tested before: golden cross, MACD crosses, stochastic, CCI, Money Flow Index, Bollinger and Keltner breaks, squeeze, Donchian 20 and 55, Ichimoku, Parabolic SAR, Aroon, Chaikin Money Flow, Heikin-Ashi, RSI and MACD divergence, EMA 9/21, DI cross, pocket pivot, OBV leading price. Exits: +5%/-3%/10 days; 1:3 with a 2 ATR stop; 8% stop with a Supertrend trail; 20- and 60-day holds; for patterns also their own stop and measured-move target. Scoring: each trade minus the same-day average of all members with the same exit ("excess"), averaged per date so crowded dates cannot carry a rule (the lesson of backtest42b). Rules picked on 2006-2016, checked on 2017-2026.

- **No signal alone is worth trading.** On +5%/-3%/10 days every one of the 84 sits between -0.19% and +0.34% excess; the best with a real sample are CCI crossing up through -100 (+0.08%, t 3.4) and the daily ascending triangle (+0.16%, t 3.0, 47.7% wins, +0.06% per trade). Those are far below what costs and a miss or two would eat.
- **Breakout-style signals are slightly negative:** Donchian 20 and 55 (-0.05%, -0.06%), Bollinger and Keltner upper-band closes (-0.02%), weekly Supertrend flip up (-0.19%, t -2.8), golden cross (-0.03%).
- **Patterns with their own stops and targets do not beat random stocks given the same stop and target:** daily double bottom 62.6% wins and +1.54% but only +0.30% over random (t 1.1); ascending triangle -0.36%; symmetrical triangle -0.28% (t -2.1); inverse head and shoulders -0.80% (t -2.4); bull flag -0.13%; weekly versions between -0.90% and +0.26%. The high win rates come from targets that are closer than the stops (reward:risk 0.8 for double bottoms), not from the pattern.
- **Signal plus one or two conditions (5,945 combinations per exit):** the best of 2006-2016 mostly use "ATR under 2%" and fade afterwards. On the 1:3 exit and the 20-day hold, none of the combinations with t >= 3 in the first half reached t >= 2 in the second; on +5%/-3% 13 of 148 did, the best being Aroon cross + daily Supertrend up + ATR under 2% at +0.17% excess. Across all combinations, fewer cleared t >= 2 in 2017-2026 (56 to 117) than chance alone would give (about 137).
- **The trail exit looks good only against the wrong baseline.** Signals show +0.4% to +1.0% "excess" there because the all-days baseline includes days when Supertrend is already down. Against any member-day with Supertrend up (+0.83% per trade; +1.03% when the uptrend is 20 days old or less) they are level: Supertrend flip +1.19%, Aroon cross +1.28%, weekly EMA cross +1.30%, Donchian 20 +0.77%, pocket pivot +0.78%. backtest40 showed that trail earns less than holding SPY.
- **Atrox Black Edition - Quad Consensus (TradingView vFlmqpJW), re-implemented from its published source:** four engines (Bollinger 100/1.5 trend line; Supertrend on close 6.5 x ATR11 with SMA9; Supertrend on close 7 x ATR10; range filter 200/7.5), consensus window, 0-100 score and volatility filter as written. On daily bars every engine and every preset did worse than a random same-day stock on every exit: script defaults (3 engines within 15 bars) -0.21% on +5%/-3% (t -3.0), -0.43% on 1:3, -0.51% on a 20-day hold, -0.77% on 60 days (3,315 signals); Conservative preset -0.30% to -0.78%. On weekly bars it is indistinguishable from zero (79 to 1,421 signals, |t| under 2 except negatives). Its default levels (target 2.5 ATR, stop 12 ATR) win 69 to 74% of the time, and so does any stock on any day with those levels (the consensus signals average -0.55% below that baseline): the win rate comes from a stop nearly five times further than the target.
- **Decision:** nothing here is a strategy, so no portfolio test was run. Not tested: shorts, intraday bars, and the script's "Sniper" and "Stealth" presets.

### Double bottom as a signal, and the HTF Sweep CISD script (backtest44.mjs, 2026-11-11)

Same 20-year point-in-time S&P 500 data, entry fills simulated on daily bars, stop first when a bar touches both, 0.1% cost per side.

**Daily double bottom, own stop and measured-move target, 40-day limit (1,144 trades, about 55 a year across the whole index):**
- 62.6% wins, +1.57% per trade, but the average win is +7.84% against an average loss of -8.93% (reward:risk 0.81). Random stocks bought the same day with the same stop and target distances made +1.27%; the difference is +0.25% (t 0.9).
- The first half carried it: +1.01% over random in 2006-2016 (t 2.5), -0.01% in 2017-2026 (t -0.0).
- With the app's kind of levels it is nothing: +5%/-3%/10 days 44.5% wins, +0.04% (random +-0.01%); +9%/-3%/20 days 35.1%, +0.16% (random +0.28%).
- As a portfolio (10 equal slots, every signal taken while a slot is free): 5.3% a year, worst drop 25%, invested 42% of the time, against 10.7% for SPY.
- **Decision:** not added as a signal. The win rate comes from a target closer than the stop, the edge over random is not distinguishable from zero and was absent in the last ten years.

**HTF Sweep CISD Setups [WillyAlgoTrader] (TradingView M0FCXfZC), default long setup rebuilt from the published source:** a daily low takes out an untaken higher-timeframe low (previous candle or any of the last 10), then within 36 bars a candle with a body of 0.5 ATR or more closes over the last 3-bar swing high formed before the swept low (the "breaker"); limit entry at that swing candle's close, cancelled after 60 bars; stop at the swept low; risk between 0.25 and 3 ATR; targets 1R, 2R, 3R with break-even after 1R. The script is built for 1 to 15 minute charts. On a daily chart its own pairing uses the monthly candle as the higher timeframe, so that and the weekly candle were tested. Kill zones, SMT and the other optional filters are off by default and intraday-only, and were not used.
- **Against random stocks bought the same day at the open it looks like an edge:** monthly, 7,354 filled trades, all out at 2R 40.5% wins, +0.73% per trade, +0.48% over random (t 3.8), positive in both halves; weekly, 29,613 trades, +0.26% over random (t 4.0).
- **It is the limit order, not the setup.** Entered at the next open instead, the same setups are -0.07% to -0.39% against random. And random stocks given the same resting order (limit the same percent under the close, same stop, same expiry) do just as well: difference -0.07% (1R), -0.06% (2R), -0.31% (3R), +0.01% (thirds) on monthly; -0.04% to -0.06% on weekly. Buying only after a pullback fills at a better price on any stock.
- **As a portfolio (10 equal slots, all out at 2R):** monthly 10.3% a year with a 54% worst drop and 90% invested; weekly 7.7% with a 62% drop. All out at 3R: 7.3% and 3.1%. That is the index's return and drawdown (SPY 10.7%, 55%) with 2,500 to 3,800 trades.
- 23 to 26% of setups never fill, and those are the ones that ran away.
- **Decision:** not an edge on daily bars. Not tested: the intraday timeframes the script is designed for (no long intraday history), shorts, the other four entry models (order block, FVG, IFVG, unicorn).

### Intraday: HTF Sweep CISD and Atrox on 5-minute, 15-minute and hourly bars (backtest45.mjs, fetch_intraday.mjs, atrox.mjs, 2026-11-11)

Yahoo intraday bars for the current S&P 500, regular session: 5-minute bars for the last 60 trading days (2026-08-18 to 2026-11-10, 502 stocks; 15-minute bars are built from them) and hourly bars for about 3 years (2023-12-13 to 2026-11-10, 492 stocks). That is all the free source holds. Long side only, signals on a bar close, market entries at the next bar's open, stop first when a bar touches both, positions may run overnight, 120-bar limit, 0.02% cost per side (spread only). Each trade is compared with 5 random stocks at the same timestamp given the same order and exit (for limit entries, the same resting order), and the differences are averaged per day. The Atrox code is the backtest43 re-implementation, shared through atrox.mjs.

- **HTF Sweep CISD on its own timeframes** (5-minute with 1-hour HTF, 15-minute with 4-hour HTF, hourly with daily HTF, the script's pairings): no edge on any.
  - 5-minute: 20,004 setups, 25% never filled, average stop 0.40%. All out at 2R wins 30.5% and averages -0.053% per trade; against the same resting order on random stocks -0.012% (t -1.1). Market entry -0.10% per trade, -0.03% to -0.06% against random.
  - 15-minute: 5,474 setups. All out at 2R 33.4% wins, -0.012%; +0.008% against random (t 0.2).
  - Hourly, 3 years: 29,819 setups, average stop 1.46%. All out at 2R 34.0% wins, +0.114%; -0.026% against random (t -0.7). All out at 3R 27.2% wins, +0.148%; -0.007%.
- **Atrox Quad Consensus** (four engines alone and six consensus settings, four ATR exits): nothing separates from random on any timeframe.
  - 5-minute: every row averages below zero after costs (-0.04% to -0.08% per trade on 1 ATR stops); differences against random -0.07% to +0.01%.
  - 15-minute: differences -0.18% to +0.08%, none with |t| over 2 in its favour.
  - Hourly: script defaults (5,262 signals) -0.003% to +0.064% against random; the Conservative preset is the best at +0.08% to +0.32% (t 1.1 to 1.6, 1,385 signals), which is not significant across 24 preset-by-exit rows.
  - Its default levels (target 2.5 ATR, stop 12 ATR) win 71 to 80% of the time on every timeframe, and so do random stocks with the same levels.
- **Costs decide the short timeframes:** the average 5-minute bar range is 0.20% of price, so a 1 ATR stop is about five times the round-trip spread; a signal would need a real edge of several hundredths of a percent per trade just to break even.
- **Limits:** 60 days of 5- and 15-minute data is one market stretch; current index members only; no shorts; the sweep script's kill-zone, SMT and other optional filters and its four other entry models were not tested; fills at the bar's open and at limit prices are assumed.
- **Decision:** neither script is an edge intraday on S&P 500 stocks.

## Lorentzian Classification reading (backtest47.mjs, 2026-11-11)

`node --max-old-space-size=6000 backtest47.mjs > backtest47.out` runs the shipped port of jdehorty's Lorentzian Classification indicator (`worker/lorentzian.js`: the script's own logic and default settings, MPL 2.0) on the previous 250 daily bars, for every point-in-time S&P 500 member since 2006 on every 20th trading day (101,093 stock-days), and compares its prediction (-8 to +8) with the next 4 and 10 days, close to close, no costs.

- **It did not predict in its stated direction.** Against the same-day average of all sampled stocks, "leans long" was -0.033% over 4 days (t -1.9) and -0.072% over 10 days (t -2.7); "leans short" was +0.028% (t 1.5) and +0.065% (t 2.3). Predictions of +5 or more were -0.049% over 4 days (t -2.1).
- With the indicator's own volatility and regime filters applied, the long and short signals were both within noise (t between -1.4 and 0.8).
- The small opposite-direction effect was stronger in 2006 to 2015 than since 2016 and is far too small to trade after costs.
- Why the direction is odd: the script labels each bar by comparing the close four bars earlier with that bar's close (`src[4] < src[0] ? short : long`), so a neighbour votes long when the price had fallen into it. On daily stock bars that is a short-term mean-reversion vote, and short-term reversal was weak in this sample.
- An earlier approximation (exact 8 nearest neighbours, each voting by whether the close was higher four days later) also showed nothing: t between -1.3 and 0.3 on 404,374 stock-days.
- Limits: daily bars only and one year of history per reading (the worker's data), where the TradingView default looks back 2,000 bars; kernel regression and the entry and exit rules were not ported or tested.
- Decision: shown on the idea detail as information only, with this result stated next to it. It does not affect the score, the ranking, stops or exits.

## Residual momentum and earnings surprise as ranking signals (backtest48.mjs, backtest49.mjs, fetch_earnings_eps.mjs, 2026-11-12)

Two stock-selection ideas from Kakushadze and Serur, "151 Trading Strategies" (SSRN 3247865, sections 3.7 and 3.2). The paper gives formulas only, no results, so both were tested here. Point-in-time S&P 500, next-open entry, 0.1% cost per side.

### Residual momentum (backtest48.mjs, 20-year bars)

`node --max-old-space-size=6000 backtest48.mjs > backtest48.out`. Each stock's daily return is regressed on SPY (and, in a second version, on SPY plus its sector average) over 756 days; the residuals from 12 months ago to 1 month ago are summed and divided by their standard deviation. Compared with plain 12-1 month momentum and with momentum divided by volatility. 224 monthly cross-sections, 2008-02 to 2026-09, about 383 stocks each.

- **It did not rank the next month.** Rank IC against the next 21 sessions: -0.001 (market version, t -0.1) and -0.002 (market and sector, t -0.2). Top fifth minus the universe: -0.08% a month for both (t -0.6 and -0.8). Plain momentum was just as empty (IC 0.002, t 0.1).
- **No era helps.** IC between -0.019 and +0.021 in 2008-2012, 2013-2017, 2018-2022 and 2023-2026, no t above 1.4.
- **It did not sort Supertrend flips.** App-gated flips (1,824): top fifth 41% to 42% wins against 43% overall; top fifth minus the rest, average difference intervals all span zero (for example -1.74 to +2.28 points for the market-and-sector version). Same on all 25,181 daily flips.
- **The one thing it does as published:** smaller crashes. Worst month for top minus bottom fifth: -14% (market and sector) against -29% for plain momentum.
- The 2023-2026 top fifth looks good on gated flips (52% wins, +5% to +6.7%, n 79 to 91) for every momentum version, plain included. That is the recent large-cap momentum run, not residual momentum, and it is absent in 2008-2022.
- Limits: the 20-year bars leave out delisted stocks; sectors are today's classifications; market and sector only, not the three Fama-French factors of the original study.
- **Decision:** not added.

### Earnings surprise drift (backtest49.mjs)

`node fetch_earnings_eps.mjs` then `node backtest49.mjs > backtest49.out`. Robinhood's earnings feed with the EPS estimate and actual: 3,287 reports of 514 stocks, reaction days 2025-04-09 to 2026-11-04 (the feed holds about five quarters). Buy at the open after the reaction day (the first session that trades on the news), hold 5, 10, 21 or 42 sessions. Benchmark: the average index stock bought at the same open and held the same span (the average stock lagged SPY by about 1 point a month in this window, so SPY would understate every group). t-statistics are clustered by report week.

- **The size of the EPS surprise sorted the following weeks.** Reports ranked within their calendar quarter by (actual - estimate) / price. The top fifth beat the average stock by +0.76% over 5 sessions (t 3.0), +1.16% over 10 (t 3.3), +1.41% over 21 (t 3.5) and +2.03% over 42 (t 4.7). The bottom fifth lagged by -1.09% over 21 (t -2.6) and -1.55% over 42 (t -2.5). Top minus bottom: +2.50% over 21 sessions (t 4.4), +3.58% over 42 (t 5.3).
- **It held in each part of the sample.** Top minus bottom over 21 sessions: +2.85% in 2025 reports (t 4.2), +2.15% in 2026 (t 2.4), and positive in all six quarters with a full 21 sessions (+1.5% to +4.3%). Against the stock's own sector average: +1.77% (t 3.3). Scaled by the estimate instead of the price: +2.19% (t 3.4). The top fifth is spread across sectors (largest: Financials 17%, Health Care 12%, Information Technology 12%).
- **With a cut-off known in advance** (the previous quarter's 80th percentile, about 0.2% of the share price): 596 reports at or above it beat the average stock by +1.32% over 21 sessions (t 3.1) and +2.22% over 42 (t 4.2); the 2,211 below lagged by -0.60% and -0.86%.
- **It is a ranking signal, not a high win rate.** Raw, after costs, the top fifth was up 60% of the time over 21 sessions for +2.54% on average; all reports 52% and +0.95%; the bottom fifth 48% and -0.01%.
- **A plain beat or miss says little:** 82% of reports beat. Beat minus miss +0.81% over 21 sessions (t 1.4), and nothing against the sector average.
- **The reaction-day move did not predict:** top fifth minus bottom fifth -0.47% over 21 sessions (t -0.7); positive in 2025, negative in 2026. "Beat and the stock rose" is no better than any other report.
- **Supertrend flips within 20 sessions after a report, by that report's surprise** (Supertrend-line exit, 60-session limit). All 2,254 daily flips: top-fifth surprise 48% wins, +4.04% (n 218); other fifths 38% wins, +0.94% (n 636); bottom two fifths 32% wins, -0.55% (n 307); no recent report 40% wins, +1.53%. App-gated flips are too few to judge (176; top fifth n 27, 41% wins, +0.86%; bottom two fifths n 31, 26% wins, -2.43%).
- **Limits:** 19 months in one mostly rising market, six earnings seasons; the estimates are the feed's current record and may not be exactly what was known before the report; the within-quarter fifths use the whole quarter's reports (the advance cut-off above does not); longer earnings history is needed before this drives a rule.
- **Candidate:** give the ranking agent the last report's EPS surprise as a share of price as an evidence signal (large positive: supportive; negative: a caution on a fresh flip), shadow-mode first.
- **Built in shadow mode (2026-11-12):** `worker/runtime.js` reads the last report's EPS estimate and actual from the earnings-feed reply it already fetches (no extra request) and stores three fields with every logged pick and every filtered-out idea: `eps_surprise_pct_of_price`, `eps_report_days_ago`, and `eps_surprise` (BIG_BEAT at 0.2% of price or more, BEAT, MET or MISS, set only when the report is 30 calendar days old or less). Nothing reads them: not the score, the filters, the ranking model or the debate. US stocks only. Review once enough graded picks carry a label.

## IBD-style market outlook and exposure (ibd_exposure.mjs, output in ibd_exposure.out)
SPY + QQQ daily, 2006-2026, as stand-ins for the S&P 500 and Nasdaq. State machine from the public IBD rules: follow-through day (day 4-30 of a rally attempt, 1.25% gain on higher volume, either index), distribution days (down 0.2%+ on higher volume, 25-session expiry or +5%, counted from the follow-through), uptrend / under pressure (5+ distribution days) / correction (7+ with both indexes under their 50-day average, or 8% off the uptrend's peak). The exposure ladder is ours: IBD's own bands are subscriber-only. Now live as `marketOutlook` in worker/runtime.js (US only, shown on the market trend card in the app and dashboard; checked by scripts/check-outlook.mjs).
- **It cuts the damage in crashes but gives up too much return.** On the 50/50 mix: CAGR 5.0% vs 13.0% buy and hold, max drawdown -27.8% vs -53.7%, Sharpe 0.57 vs 0.71, average exposure 51%. The plain "close over the 200-day average" filter does better on every measure (CAGR 10.3%, max drawdown -21.8%, Sharpe 0.82, 80% invested). 2008: -23.0% vs -49.3% buy and hold; 2022: -9.7% vs -27.7%; COVID +3.4% vs -10.1%.
- **Weak in 2006-2015** (mix CAGR 2.4% vs 9.3%), better in 2016-2026 (7.4% vs 16.8%, max drawdown -19.9%).
- **Follow-through days are weak evidence.** 100 events at 1.25%: 46% failed (closed under the follow-through low within 15 sessions); average 60-day SPY return after one 1.9% vs 2.8% on any day. At 1.70%: 65 events, 38% failed, 3.3%.
- **Distribution days only help at the extreme:** 8+ in the 25-session count gave a 24% chance of a 5% fall within 20 sessions vs 16.7% overall; 0-7 sat between 11% and 16%.
- **Not a knife-edge, never good:** across 24 threshold combinations CAGR stays 4.3% to 6.8%.
Modelling fixes on the way: old distribution days carried past a follow-through; a rally attempt that never ages out in a steady bull market; a count of 7 alone sent calm 2017 to "correction" (now needs both indexes under their 50-day). Conclusion: a display of market conditions, not a rule that moves money.

## Signals-and-overlays style toolkit, our own rules (backtest50.mjs, 2026-12-04)

LuxAlgo Signals & Overlays is closed source, so this tests OUR rules built from its public description: Smart Trail (ratcheting 2.5 ATR trail on closes), Trend Catcher (fast Kaufman adaptive average), Reversal Zones (EMA20 +- 2.5 ATR), Confirmation strong+ and normal, Contrarian bottom. Long side only, point-in-time S&P 500, next-open entry, 0.1% per side, one open trade per stock and signal, compared with every member stock-day above its 200-day average under the same exit. 120 cells (6 signals x 5 filters x 4 exits), so about 6 would pass |t| > 2 by chance. Parameters were fixed up front and not tuned.

- **Confirmation normal (retracement ends in an uptrend):** no edge, slightly below control at every exit.
- **Confirmation strong+ (Catcher turns up above the Trail) and Trail flips up:** the same kind of edge as the app's Supertrend flip. On the trail exit about +0.69% per trade with 38% wins against +0.19% for the control, but the edge is twice as big in the first half (+0.98%) as in the second (+0.34%). On short holds there is nothing.
- **Contrarian bottom (close under the lower zone, RSI14 under 30):** +0.4% to +0.8% per trade, 49% to 57% wins, positive in both halves, t 4 to 7. This is an oversold bounce in the same family as the retired dip scan. Trades cluster in a few selloff weeks, so the t-stats are overstated, and it was not tested against the market-stress gate that the dip research found mattered.
- **Overlay filters** (Trail up, Catcher up, ADX 25, above 200-day) changed almost nothing.
- **Win rate:** nothing here gets near the 85% goal. Best cells are 50% to 57% wins at about +0.7%.
- Conclusion: the overlays add no new edge beyond what Supertrend and the dip research already showed. Nothing is added to the app.

## Contrarian bottom with a market-stress gate (backtest51.mjs, 2026-12-04)

Same rules and setup as backtest50, now splitting the Contrarian bottom by market state (SPY 5-day return) and the 200-day average. 40 cells.

- Without a gate the signal earned +0.3% to +0.8% per trade but was unstable between halves. Calm-market trades (SPY 5d above -1.5%) earned about +0.1% to +0.4% with 47% to 55% wins.
- With SPY down 1.5% or more over 5 days: +0.9% to +1.05% per trade at 10 days, but about 0 in the first half and +1.5% to +1.9% in the second, so it rides a few selloff periods.
- Most consistent cell: strong+ (RSI2 under 5) above the 200-day average with the gate open, 1.5 ATR stop and 3 ATR target within 10 days: +1.16% per trade, 53% wins, 236 trades, positive in both halves (+1.48%, +0.87%), t 3.3. Chosen after seeing 40 cells, so treat as unproven.
- Shipped as an experimental scanner (CONTRARIAN, logged under its own strategy for live results) together with information-only chart overlays (worker/overlays.js: Smart Trail, Trend Catcher, Reversal Zones). The overlays are context only; backtest50 found no edge from them.

## Support / resistance bounce (backtest52.mjs, 2026-12-07)

Swing-pivot levels (5 bars each side, known 5 bars later), last 120 bars. Long: a bar tests support and closes back above it on an up bar. Short: the mirror at resistance. Same S&P 500 point-in-time setup, next-open entry, 0.1% cost per side. Filters: 200-day side, Supertrend, Smart Trail, 2+ touches. 56 cells, each compared with a same-exit, same-trend-side control.

- **Long bounce: no edge.** Hold 5 days -0.06% (control -0.05%). Best cells are +0.1% to +0.3% per trade, only about +0.1% over the control, t about 2 (chance level for 56 cells), and the first half is better than the second. About 50% wins.
- **Short rejection: loses money** (-0.5% to -0.6% per trade, 34% to 39% wins). It only looks "better than control" because shorts lose against the rising market.
- **Trend filters and 2+ touches** changed almost nothing. Cells with t above 3, both halves positive and above the control: 0.
- Conclusion: a plain support/resistance bounce is not a scanner. Nothing is added to the app. It could still be used as context on a chart (nearest level), like the overlays, but not as a reason to take a trade.

## Confluence on the Supertrend entry (backtest53.mjs, 2026-12-07)

Base: Supertrend flip with the ADX gate, exit under the Supertrend line, 476 trades (44.5% wins, +2.15% per trade, 40 days). Ten other signals checked on the flip day, each alone and by how many agree.

- **Trail up and Catcher up are true on every flip** (476 of 476), so they are the same information as Supertrend, not a second opinion.
- **More signals agreeing did not help:** 6-7 agree +2.62%, 8-10 agree +1.96%, all four overlay factors +1.25% (39.7% wins). The best overlay bucket was 3 of 4 (+3.41%), which is noise, not a rule.
- **Nothing passed t > 2** across 10 single factors. Closest: ADX >= 25 (+4.34% vs +0.85%, t 2.0, positive in both halves), which only says stronger trends win more.
- **Worse with a nearby support level** (+1.29% vs +3.01%, t -1.2), the opposite of the bounce idea.
- **Hint, not a finding:** flips taken while SPY was below its 200-day average earned +9.05% (55% wins) but only 47 trades, t -2.4 for the SPY-up group; one of ten cells.
- Conclusion: stacking overlay and level signals on top of Supertrend does not raise the win rate or the average. Nothing is added to the app.

## Acting on a Supertrend flip before the close (backtest54.mjs, 2026-12-07)

Hourly bars (Dec 2023 to Nov 2026, about 3 years, 333k stock-days). A provisional daily bar at 1:30pm or 3:30pm New York is run through the same Supertrend(10,3) step; if it flips up (ADX gate from the previous day) we enter at that price. Exit: a daily close under the Supertrend line. Baseline is the app's way: confirmed close, enter next open (336 trades, 43% wins, +2.14%).

- **Acting early loses.** Every alert entered at the checkpoint price: 1:30pm -1.95% per trade (28% wins), 3:30pm -1.40% (32% wins). 25% to 30% of intraday flips are gone by the close, and those lose about -6% each (a day or two held).
- **Even the ones that confirm are weak:** entering at 3:30pm earned +0.27%, at the next open +0.17%, against +2.14% for all confirmed flips.
- **Why:** flips already showing at 3:30pm earned +0.18% (181 trades). Flips that only happened in the last half hour, a strong close, earned +4.43% with 50% wins (155 trades), positive in both halves (+3.03%, +6.91%). One split chosen after the fact, so treat as a hint. It fits the entry-timing evidence: the setups that win are the ones still strong at the close.
- Conclusion: for Supertrend, do not alert before the daily close. Alert right after the close (flip confirmed), and test a "strong close" filter live before using it to rank.

## Follow-through trigger price on a Supertrend flip (backtest55.mjs, 2026-12-07)

Daily flip + ADX gate (476 flips). Instead of the next open, a buy-stop at a trigger for up to 5 sessions (cancelled if the trend flips back), same exit.

- **Waiting for a breakout level made entries worse.** Flip-day high: filled 78%, +1.09% per trade vs +1.92% for the same flips bought at the next open (second half -0.40% vs +0.63%). Flip close + 0.5 ATR: +1.13% vs +2.21%. Flip close + 1 ATR: filled 54%, +0.87% vs +3.16%. Flip close + 0.25 ATR: +1.01% vs +1.59%.
- **The flips a trigger never filled were weaker** (flip-day high: 30% wins, -1.11% per trade), but not weak enough to pay for buying higher.
- **As an exit warning it also lost:** leaving at the close of session 5 when the flip-day high was never beaten cut the average from +2.15% to +1.66% (win rate 44.5% to 40.1%).
- Conclusion: no price level "confirms" a flip. Buy the confirmed flip at the next open, as the app does. No trigger price or follow-through level is added to ideas. New flips already enter the ranked list on the next 15-minute scan (rules ranking); the AI shortlist re-ranks a changed list within about an hour.

## Multi-timeframe: 4-hour idea with 1-hour entry, and 1-hour idea with 15-minute entry (backtest56.mjs, fetch_intraday_update.mjs, 2026-12-08)

Question: instead of daily bars, read the idea on a higher intraday timeframe and work out the entry and exit on a lower one. Current S&P 500 (about 495 stocks), regular session, long side only. Hourly bars 2023-12-13 to 2026-12-08 (3 years, 4-hour bars built as 09:30-13:30 and 13:30-16:00); 5-minute bars 2026-08-18 to 2026-12-08 (73 trading days, 15-minute bars built from them). `fetch_intraday_update.mjs` tops the files up and merges, because Yahoo keeps only 60 days of 5-minute bars.

Ideas on the idea timeframe's bar close: (flip) Supertrend(10,3) turns up; (dip) Supertrend up 5+ bars and RSI(2) crosses under 10. Entries on the lower timeframe, valid for 8 bars: next open; limit at the 20-EMA (needs a 0.03% trade-through); buy-stop over the last 4 bars' high; RSI(2) under 10. Exits with R = 2 ATR(14) of the lower timeframe: all out at 1R, all out at 2R, lower-timeframe Supertrend flips down, idea-timeframe Supertrend flips down (hard stop at -1R always; stop first when a bar touches both; on the bar of an intrabar fill only the stop counts). Costs 0.02% and 0.05% per side. Each trade is compared with 4 random stocks at the same timestamp given the same entry and exit (A), and with 4 random stocks already in an idea-timeframe uptrend and above their 20-EMA (B); differences averaged per day. 32 rows per idea, so only |t| near 3 deserves a second look.

- **1-hour idea, 15-minute entry: nothing.** 4,057 flips and 5,792 dips; every row is at or below zero against random stocks (best +0.08%, t 0.7). Gross returns are negative on most rows (flip, next open, 1R: -0.08% per trade, 47.6% wins) and the stop is only 0.9% to 1.2%, so costs of 0.04% to 0.10% round trip take a large share. Only 73 days of data, one market stretch.
- **4-hour idea, 1-hour entry, buying the next open: no edge.** 10,837 flips: +0.02% (t 0.5) against random on a 1R exit, 0.00% on 2R, -0.03% on the lower-timeframe Supertrend trail, -0.12% on the 4-hour trail. 15,631 dips: -0.04% to -0.06%, trail -0.04% to +0.00%. The flips make +0.06% to +0.30% per trade gross, but so do random stocks at the same moment.
- **Break-out entries and RSI(2) entries lose** on 4-hour dips (-0.13% to -0.18% against random, t down to -3.2) and add nothing to flips.
- **One lead: 4-hour flip, then a 1-hour limit at the 20-EMA.** 2,800 fills of 10,837 flips (26%). All out at 1R: 54.0% wins, +0.31% per trade gross (+0.27% after 0.02% per side, +0.21% after 0.05%); against random stocks +0.26% (t 3.4, 601 days), against matched uptrend stocks +0.18% (t 2.3). 2R: +0.58% gross, +0.27% vs random (t 2.4), +0.12% vs matched (t 1.0). Idea-timeframe trail: +0.83% gross, +0.33% vs random (t 1.7). Different random draws with 8 controls: +0.22% (t 3.3) and +0.20% (t 2.8); a stricter 0.1% trade-through: +0.22% (t 3.0), +0.21% (t 2.7); first and second halves both positive (+0.16% / +0.29%).
  - **But it is not stable by year:** 2024 -0.06% to +0.06% (t under 0.6), 2025 +0.28% to +0.31% (t 2.2 to 2.8), 2026 +0.34% to +0.52% (t 2.3 to 2.4). Chosen as the best of 64 rows in this plan, so expect some of it to be selection. The first version of the test, which let a limit fill and the 1R target happen in the same bar, showed t 6.7: that was a simulator bias, removed above.
  - Not tested: whether it adds anything over the daily Supertrend flip bought at the next open (the app's way), trading at 4 to 5 fills a day across the index, real limit-order fills on a broker, and survivorship (current members only).
- **Decision (updated 2026-12-08, at the user's request):** the 4-hour flip plus 1-hour pullback limit is built as an experimental fifth scanner, `INTRADAY` ("4H idea, 1H entry", `worker/runtime.js` intradayInputs and buildIntradayScan, `scripts/check-intraday.mjs`). Entry: buy limit at the 1-hour 20-EMA as it stood when the 4-hour bar closed, valid for 8 hourly bars. Stop: 2 hourly ATRs under the entry (1R); targets +1R and +2R; closed by day 10 (only the 1R exit was the tested best, and the 1-hour Supertrend trail tested weakest). Picks are logged under their own strategy only once the limit has filled, so the existing Supertrend record and its daily-line exit are untouched. The 1-hour-idea / 15-minute-entry version showed nothing and is not built.
- **Short side (added 2026-12-08, also at the user's request; `SIDE=short node backtest56.mjs A`):** the exact mirror (4-hour Supertrend flips down, sell-short limit at the 1-hour 20-EMA trading 0.03% up through it, stop 2 hourly ATRs above, targets below). It loses money. 2,904 fills from 10,891 flips: all out at 1R 48.6% wins, -0.05% gross and -0.09% per trade after 0.02% costs per side (-0.15% at 0.05%); 2R -0.05% net, 33.1% wins. Against random stocks given the same order and exit it is +0.09% (t 1.0) on 1R, +0.22% (t 1.9) on 2R and +0.28% (t 2.6) on the 1-hour Supertrend trail, but random shorts lose in a rising market, so that is a smaller loss, not a profit. By year against random on 1R: 2024 -0.09%, 2025 +0.23%, 2026 +0.56%. Next-open entries lose -0.17% to -0.63% net on every exit. The app carries the short as INTRADAY_SHORT evidence (n 2,904, 49% wins, -0.09% per trade, experimental) so the ranking caps its score at 40 and it sits at the bottom of the list; it is logged under the same INTRADAY strategy with direction SHORT. Judge it on live fills for 2 to 3 months.

## Stock-selection rules on the Supertrend flip: minimum price and top N per sector (backtest57.mjs, 2026-12-08)

Daily Supertrend flip with the ADX gate, exit under the Supertrend line, 0.1% per side, point-in-time S&P 500 members, 2006-2026, 2,072 trades (43.0% wins, +1.06% per trade). Rules applied at the signal date and compared with the trades they exclude. Price is the Yahoo adjusted close (adjusted for dividends too, so old prices read lower than they were; the 2016-2026 column is the fairer one). "Top N" ranks the stock inside its GICS sector by 50-day average dollar volume among that day's members, because market caps are not in the data.

- **Minimum price does not help.** $50+: +1.07% (t 0.0 against the excluded), the excluded under-$50 trades earned +1.06%. $20+: +0.73% (t -2.6); the stocks under $20 earned +2.73%. $100+: +1.92% (t 1.7), but nearly all of it is 2016-2026 (+1.99%; only 58 trades in 2006-2015), so it is partly the date, not the price.
- **Top N per sector does not help.** Sector sizes on signal dates: median 41, 90th percentile 62, max 79, so "top 100" excludes nothing and "top 50" excludes 106 trades (5%) that earned +3.43%, better than the rest (kept +0.94%, t -2.2). Top 30: +0.83%; top 20: +0.82%. Bigger is not better inside a sector: rank 1-10 +0.75%, 11-25 +0.93%, 26-50 +1.14%, 51+ +3.43% (106 trades).
- **Whole-index size** (top 100 / 200 / 300 by dollar volume): +1.35% / +1.12% / +1.01%, none significant (t 0.5 / 0.2 / -0.4); the top 100 is better only in 2016-2026 (+1.90% vs +0.79% before).
- **Combined $50+ and sector top 50:** +0.93%, below the base; the 2006-2015 half is negative (-0.25%).
- **Today's universe:** 503 stocks scanned, 69 under $50 and 8 under $20; sectors hold 21 to 83 stocks (Industrials 83, Information Technology 76, Financials 76, Health Care 60 are the only ones over 50).
- Conclusion: neither rule adds an edge to the daily Supertrend flip; the S&P 500 list is already a large-cap filter. Not tested: the intraday 4H/1H scanner (costs matter more there), market-cap ranks (no data), non-S&P stocks.

## Liquidity floor on the 4H/1H scanner (backtest56.mjs with LIQ=1 and MINDV, 2026-12-08)

Same hourly data and rules as the 4-hour idea / 1-hour entry test (about 495 current S&P 500 stocks, 2023-12 to 2026-12, 0.02% per side). Liquidity = average dollars traded per day over the previous 20 sessions (hourly close x volume), known at the signal. Floors of $50M, $100M, $200M, $400M and $800M a day, price floors of $20, $50 and $100, and fifths by liquidity (`LIQ=1`); then the best floors rerun with the random-stock controls held to the same floor (`MINDV=100e6|200e6|400e6`, 8 controls, new seed) so the signal is compared with equally liquid stocks.

- **Most of the universe is liquid already:** the middle fifth of trades is $190M a day; the bottom fifth runs $3M to $118M and only 4% of fills come under $50M a day.
- **Raw returns rise with liquidity on the pullback entry (long, 4-hour flip):** all out at 2R, net +0.54% for all 2,783 fills, +0.60% at $100M+ (2,372), +0.70% at $200M+ (1,561), +0.84% at $400M+ (799); 1R: +0.27%, +0.29%, +0.34%, +0.44%. Bottom fifth +0.25% (2R), top fifth +0.85%. Idea-timeframe trail: +0.79% all, +1.13% at $400M+.
- **But the edge over random stocks does not rise:** with controls held to the same liquidity, 1R against random was +0.26% (t 3.4) with no floor, +0.17% (t 2.1) at $100M+, +0.14% (t 1.5) at $200M+, +0.07% (t 0.6) at $400M+; 2R +0.27% (t 2.4), +0.18%, +0.12%, -0.01%. The bigger raw returns belong to the stock group (big, volatile names, whose 1R is wider: the stop averages 2.4% at $400M+ against 1.6% in the bottom fifth), not to the signal. At $200M+ the year 2024 is -0.46% (t -2.2) against random.
- **Price floors do nothing for the pullback entry** ($50+: +0.27% against +0.26% below, t 0.1), and hurt the next-open entry (stocks under $50 averaged +0.24% net on 1R against -0.02% above, t -3.7).
- **4-hour dips:** no relation to liquidity or price (every row within 0.1% of the all-trades figure).
- **Shorts:** the same tilt, small: all out at 2R, -0.06% for all, +0.18% at $400M+ (829 fills, t 2.2 against the rest) and +0.35% in the top fifth against -0.22% in the bottom, but still the same story of a smaller loss in a rising market, not a profit; 1R: -0.09% all, 0.00% at $400M+.
- Conclusion: a liquidity floor is not a stock-selection edge for this scanner. It cannot hurt in the S&P 500 (a $100M a day floor drops 15% of fills and leaves the net at +0.29% against +0.27%), so it is reasonable as an execution guard for thin names, but it does not make the signal better. Not tested: bid-ask spreads (not in the data; costs are a flat 0.02% a side), market caps, and stocks outside the S&P 500.

## Average-volume floor on the 4H/1H scanner, with the $50 price rule on (backtest56.mjs, MINPX=50, LIQ=1 / MINAV, 2026-12-08)

Price of $50 or more is now a rule in the app (US stocks only). With it on, the long 4-hour flip / 1-hour pullback entry has 2,400 fills; net +0.27% on 1R and +0.55% on 2R, edge against random stocks of the same price +0.25% (t 3.3) and +0.27% (t 2.4). Average volume = shares traded per day over the previous 20 sessions.

- Raw returns rise with volume: 2R net +0.10% in the lowest fifth (under 0.7M shares a day) to +0.98% in the highest (over 4M); 1R +0.10% to +0.48%. Floors: 0.5M +0.63%, 1M +0.70%, 2M +0.85%, 4M +0.98% (2R).
- The edge over random stocks held to the same price and volume does not follow: 0.5M shares/day, 1R +0.23% (t 3.0), 2R +0.31% (t 2.8); 1M, +0.21% (t 2.3) and +0.24% (t 2.0); 2M, +0.04% (t 0.3) and +0.03% (t 0.2). Higher volume picks bigger, more volatile stocks (stop 2.5% against 1.7%), which earn more in R terms for any entry.
- Dips: no relation. Shorts: lose money at every volume level (all-out at 2R: -0.39% at 1M+, -0.48% at 2M+).
- Conclusion: a volume floor adds no edge. A floor near 0.5M shares a day drops only 12% of fills and keeps the edge, so it is safe as an execution guard; a high floor (2M+) removes the edge.

## 1:3 risk-to-reward (backtest58.mjs and backtest56.mjs with a 3R exit, 2026-12-09)

Both tests use the new stock rules (price $50+, average volume 1M+ shares). R = the stop distance.

- **Daily Supertrend flip (802 trades, 2006-2026):** the app's exit (close under the Supertrend line) averages +1.07% per trade, 42% wins, avg win +11.0%, avg loss -6.3%. Fixed stop and target: stop 2 ATR with target 3R: +0.90%, 32% wins (target 1R: +0.11%, 2R: +0.30%); stop 3 ATR with 3R: +1.50%, 38% wins, avg loss -8.0%, 54 days (2006-15 +0.28%, 2016-26 +1.86%); stop 1 ATR: negative at every target (-0.27% to -0.42%); stop 1.5 ATR with 3R: +0.19%. A 3R target adds nothing once the line exit is allowed to run: stop 2 ATR + 3R + line exit +0.65% against +0.80% with no target. 12 variants tried, so a 1.50% best case is partly luck.
- **4H/1H scanner, long, pullback entry (1,643 fills):** all out at 1R / 2R / 3R, net +0.32% / +0.70% / +0.76%, win rate 54% / 40% / 32%. Edge over random stocks of the same price and volume: +0.21% (t 2.3) / +0.24% (t 2.0) / +0.15% (t 1.1), so 2R is the best and 3R is weaker. Next-open entry: below random at every target. 4-hour dips: no edge at any target.
- **4H/1H shorts:** 1R -0.10%, 2R -0.02%, 3R -0.10%: still lose.
- Conclusion: pushing the target from 1R to 3R cuts the win rate in step (54% to 32%) and the average result barely moves, because a bigger target is hit less often. A 1:3 target is not an edge by itself. Where it helps (daily, stop 3 ATR) the gain comes from the wider stop, not the target.

## Price-action structure on the Supertrend flip (backtest59.mjs, 2026-12-12)

`backtest59.mjs` reads and runs the shipped `worker/structure.js` as is. Swings are 5-bar fractals (confirmed 5 bars later, so no look-ahead); BOS and CHoCH use closes only; a breakout is the first close beyond the prior 20-bar high with volume at least 1.4x the 50-day average as the volume flag. Same 802 flips as backtest57/58 (flip up + ADX gate, price $50+, average volume 1M+, 0.1% per side, point-in-time S&P 500).

- **App exit (close under Supertrend line):** all flips +1.07% per trade, 42% wins. Structure up +1.07% (442), structure down or none +1.07% (360), up + HH/HL sequence +2.03% (147), fresh BOS/CHoCH/breakout in 10 days +1.00% (365). Structure alone adds nothing.
- **Fresh 20-day breakout in 10 days:** +1.66% (345), 44% wins; on volume +1.89% (181), 45% wins. Higher than all flips in both halves (2006-15 +0.59% / +0.87% vs -0.21%; 2016-26 +1.90% / +2.12% vs +1.44%), but the gap is about one standard error, so it is a hint, not an edge.
- **Stop 2 ATR + 3R target:** all +0.90%; structure up +1.11%; breakout on volume +2.21%; BOS up -0.23%; UP + HH/HL + fresh -1.22%.
- **Stop at the last swing low (1 to 4 ATR) + 2R target:** all +1.37%; structure up +2.15% (46.6% wins); breakout on volume +3.00%; CHoCH down in the last 10 days -0.16%. A structural stop with a 2R target looks better than the app's own exit, but it was not tested against the same stop distance placed without structure.
- Conclusion: shipped as information only (swing labels, BOS/CHoCH lines and breakout markers on the idea chart; "Price structure" and "20-day breakout" rows in the signals list, marked weak). Nothing in the score, stop or exit reads it. Next test if wanted: the swing-low stop against an ATR stop of the same width, and the breakout as a score input judged on live picks.


## Volume profile and point of control (backtest60, 2026-12-13)

Same 802 daily Supertrend flips as backtest59 (flip up + ADX gate, next open, point-in-time S&P 500, 0.1% per side, price >= $50, average volume >= 1M). The profile is an approximation from daily bars (each day's volume spread evenly over its high-low range, 0.25-ATR bins, last 60 or 120 days, point in time): POC = fullest bin, value area = 70% of volume. `node backtest60.mjs`, output `backtest60.out`. No intraday history exists for 20 years, so an intraday profile cannot be tested.

- **Position against the POC and value area does not sort flips reliably.** "Below POC" lost with a 60-day window (+0.59% vs +1.07% for all flips) and won with 120 days (+1.98%); "POC overhead within 3 ATR" flipped the same way (-0.06% to +1.44%). Results that change sign with the window are noise.
- **Closest to a signal: clear air above** (volume in the 3 ATR above the close at most half the average): +1.65% (60 days) and +1.86% (120 days) vs +1.07%, but negative in 2006-15 and positive only in 2016-26, the same regime split as the Supertrend itself. Above the value-area high: +2.02% (60) and +1.21% (120), also negative in 2006-15.
- **A stop just under the POC** (POC 0.5-4 ATR below the close, stop 0.25 ATR under it) beats the app's 2 ATR stop (+0.83% vs +0.36% at 2R), but the POC stop is wider (2.29 ATR on average). Against a plain stop of the same average width the gap shrinks to +0.15% (+0.83% vs +0.68%) at 2R and +0.14% at 3R: within noise.
- **Decision:** nothing is added to the score, stop or exit. Information only, if shown at all.

## 5-minute entry refinement on the 4-hour idea / 1-hour setup (backtest61.mjs, 2026-12-14)

Question (from a proposed stack: 1-day direction, 4-hour structure, 15-minute setup, 5-minute entry): does a 5-minute entry trigger improve on the shipped plain 1-hour 20-EMA limit, when the risk unit stays hour-sized? Idea: 4-hour Supertrend(10,3) turns up (784 flips, 322 stocks with price >= $50 and average volume >= 1M, 5-minute bars 2026-08-18 to 2026-12-08, 73 days, long only, built from 5-minute bars). R = 2 x ATR(14) of 1-hour bars (about 2.2% of price) for every variant; exits on 5-minute bars (stop -1R, all out at 1R, 2R or 3R, close of day 5). Variants, valid 96 five-minute bars: next open (control); limit at the 1-hour 20-EMA (shipped rule); reclaim (after the limit level is touched, a green 5-minute bar closing over the 5-minute 20-EMA, buy the next open); st5 (after the touch, the 5-minute Supertrend turns up, buy the next open). Paired against the plain limit on the same events, t from per-day averages.

- **Plain limit (the shipped rule), 185 fills (23.6% of flips):** 55.7% wins and +0.12% net per trade at 1R (0.02% a side), -0.19% at 2R and -0.24% at 3R. Close to the 3-year result (54%, +0.27% at 1R) but one regime and a small sample.
- **Neither refinement beats it.** Reclaim fills 6.5% of flips and st5 4.8%. On the same events the plain limit does better by 0.8% to 1.2% (reclaim, t -2.9 to -3.2) and 1.3% to 2.2% (st5, t -3.4 to -3.9) per trade, because the refined entry is bought after price has already come back up from the limit while the stop and targets stay put. Reclaim looks fine on its own (+0.24% at 2R) only because the events that reclaim are the ones that worked; against the same events it is worse.
- **Buying the next open (no setup level) loses** (-0.07% at 1R, -0.32% at 2R), as in backtest56.
- **Decision:** the 5-minute layer is not added. If a 5-minute step is used at all it is for timing the plain limit, not replacing it. A tighter 5-minute-sized stop was not tested: costs would take a much larger share of R. Only 73 days of 5-minute history exist, so this cannot be repeated on a longer or different market.

## Intraday trend-strength (ADX) regime gate (backtest62.mjs, 2026-12-14)

Motivation: LuxAlgo screenshots (QCOM, NVDA, AAPL, PLTR, AMD on 30m and 1h) where signals looked clean when its dashboard read "Trending" and whipsawed when it read "Ranging". LuxAlgo's formula is not public, so ADX is the proxy. `node --max-old-space-size=12000 backtest62.mjs A` (4-hour idea, 1-hour entry; 3 years of hourly bars, 1,722 fills) and `... B` (1-hour idea, 15-minute entry; 73 days of 5-minute bars, 463 fills). Same set-up as backtest56 and 61: Supertrend(10,3) turns up on the idea timeframe, buy limit at the entry-timeframe 20-EMA valid 8 bars, R = 2 ATR of entry bars, stop -1R, all out at 1R, 2R or 3R; price >= $50, average volume >= 1M. Each gate is compared with the rest of the fills on the same days (t over days; fills cluster in time, so a pooled comparison is misleading). Seven gates and three exits were tried, so only |t| near 2.5 or more counts.

- **A reproduces the shipped scan:** 53% wins and +0.31% gross (+0.27% net) per trade at 1R, as in backtest56.
- **Idea-timeframe ADX (the "Trending vs Ranging" idea) does nothing.** 4-hour ADX >= 20: +0.54% vs +0.12% pooled at 1R, but against the rest on the same days +0.08% (t 0.5); 2R t -0.3, 3R t -0.8. ADX >= 25 and "rising" are the same (|t| <= 0.7). By year it flips: in 2026 the ADX < 20 fills did better (+0.51% vs +0.19%).
- **1-hour (entry-timeframe) ADX >= 20 is the only hint:** +0.29% (t 1.5) at 1R, +0.60% (t 2.1) at 2R, +0.74% (t 2.1) at 3R, but it removes only 13% of fills and is borderline given the number of tries. Not added.
- **Daily Supertrend up:** +0.40% (t 1.8) at 2R against the rest on the same days (pooled the sign is reversed, a market-regime effect). The full daily gate (up, ADX >= 20 and rising) leaves 37 fills: inconclusive.
- **B (1-hour idea, 15-minute entry) loses with or without a gate:** all fills -0.24% gross at 1R (39.7% wins). No gate beats the rest (best |t| 1.3); the best group (idea ADX >= 20 and rising, 90 fills) is still -0.16%.
- **Decision:** no regime gate is added to either scan. The screenshots' regime effect is not visible with ADX on our intraday data.
- **1-hour idea, 30-minute entry (`backtest62.mjs C`, 73 days, 633 fills):** also loses: 46.0% wins, -0.16% gross at 1R (-0.12% at 2R, -0.15% at 3R); no ADX gate rescues it (best, 1-hour ADX >= 20, is -0.11% at 1R, t 1.1 against the rest). Less bad than 15-minute (-0.24%), still no edge. Decision (2026-12-15): intraday stays 4-hour idea, 1-hour entry only; the 1H/15m section was removed and a 1H/30m section was not built.

## Chart patterns from "The Chart Pattern Trading Book" that we did not detect (backtest63.mjs, 2026-12-15)

The book (210 pages, marketing for a third-party algo service) lists 46 patterns with claimed win rates of 75% to 94%, but gives no stop, target, entry or sample size. We already detect 11 of its patterns (triangles, bull flag, double top/bottom, head and shoulders and inverse, wedges, cup and handle) and backtests 43 and 44 found none beat random stocks. `node --max-old-space-size=12000 backtest63.mjs` tests the rest with rules fixed in advance (written in the script header): rectangle, bear flag, bull and bear pennant, triple top/bottom, channel breakout and bounce, expanding triangle (megaphone), and the Gartley, Bat, Butterfly and Crab harmonics, long and short. 20 years of daily bars, point-in-time S&P 500, 43,098 pattern events; entry next open, the pattern's own stop and measured-move target, 40-day limit, 0.1% a side, compared with 5 random members the same day with the same stop and target distances (per-date average).

- **None has an edge.** Of 21 pattern-direction rows, the best is the bullish Bat (+0.81%, t 1.2, 124 events); nothing reaches |t| 3 and no row is significant in both halves. Chance alone gives a t near 2 in about one row in twenty.
- **The worst are the common ones:** bull pennant -0.96% against random (t -2.6, negative in both halves), expanding triangle break up -0.53% (t -2.0), bear flag -0.49%, triple bottom -0.57% in 2017-26 (t -2.1).
- **Win rates are nothing like the book's 75% to 94%:** 23% to 60% with the book's own targets, and the same as the random stocks given the same stop and target. Most "wins" are just a wide stop and a close target.
- **Not tested** (no precise rules in the book): Cypher, Shark, diamond, rounding top/bottom, bump-and-run. The detectors are our own reading of the descriptions, so a different reading could differ, but the whole family has now failed twice.
- **Decision:** nothing added to the chart pattern readout; it stays information only. Output: `backtest63.out`.

### The book's patterns on the book's own time frames (backtest64.mjs, 2026-12-15)

`patterns64.mjs` is one detector for every pattern (our 11 plus rectangle, bear flag, pennants, triple top/bottom, channel breakout and bounce, expanding triangle, trendline bounce, rounding top/bottom, Gartley, Bat, Butterfly, Crab and Cypher), with percentage thresholds scaled to the bar size (ATR as a share of price against 2% on daily bars) and bar counts unchanged. `node --max-old-space-size=12000 backtest64.mjs 4H|1H|30m|15m` tests each pattern on the time frame the book gives it, with the same entry, stop, target and random-stock control as backtest63 (cost 0.02% a side, 40-bar limit). 4H and 1H use 3 years of hourly bars (current S&P 500, price >= $50, volume >= 1M; 4H built from hourly); 30m and 15m use only 73 days of 5-minute bars. Outputs: `backtest64_4H.out`, `_1H.out`, `_30m.out`, `_15m.out`. Daily-frame patterns (symmetrical triangle, channel bounce) are in backtests 43 and 63.

- **Nothing has an edge on its own time frame.** 4H: 13 rows, best bullish bull flag +0.59% (t 0.9) and bearish Butterfly +0.70% (t 1.1, 57 events). 1H: 15 rows, best bullish Crab +0.60% (t 1.3, 41 events, first half only). 30m: Falling wedge +0.23% (t 1.2). 15m: Rounding bottom +0.09% (t 1.5). No row reaches |t| 3 with both halves agreeing.
- **Negative ones:** short after a down rectangle on 4H -1.26% against random shorts (t -3.6, negative in both halves, 507 events), bear pennant on 1H -0.53% (t -2.5, both halves negative), inverse head and shoulders on 4H -1.02% (t -1.7).
- **Win rates 28% to 55%**, close to the random stocks given the same stop and target, nowhere near the book's 75% to 94%.
- **Thin samples:** the Bat (14 events on 30m) and most 30m/15m rows rest on 73 days of one market regime.
- **Not tested** (no precise rules in the book): Shark, diamond, bump-and-run.
- **Decision:** all of these may be shown as information only, labelled with their time frame and with this evidence; none feeds a score, stop or ranking.

## Order blocks, built from LuxAlgo's published description (backtest65.mjs, 2026-12-17)

LuxAlgo's Price Action Concepts draws "volumetric order blocks"; its code is not public, but its library describes the concept (displacement first, the last opposite candle before it is the block, zone = that candle's high-low range, entry on the first return, stop beyond the far edge, with optional grades: a liquidity sweep before the block, a fair value gap in the leg, higher-timeframe agreement, discount/premium). `node --max-old-space-size=12000 backtest65.mjs daily|4H|1H` builds our own version with rules fixed in advance (header of the script) and tests it against 5 random stocks at the same bar with the same stop and target (1R and 2R), long and short. Daily: 20 years, point-in-time S&P 500, 14,481 block returns. 4H and 1H: 3 years of hourly bars. The volume numbers on LuxAlgo's boxes (buy/sell activity inside the block) are not in the description's rules and were not tested. Outputs: `backtest65_daily.out`, `_4H.out`, `_1H.out`.

- **No order block edge.** Pre-set main tests (all blocks, and sweep + fair value gap "grade A"), 24 rows (3 time frames x long/short x 1R/2R): best is daily bearish blocks, +0.13% at 1R (t 2.4) and +0.14% at 2R (t 2.1), but only in 2006-16 (second half t 0.8 and 1.0), and all-days shorts earn little in absolute terms (-0.40% average after costs). Everything else is within noise; grade A (sweep + gap) is tiny (302 to 468 events a side on daily) and not better.
- **Exploratory grades (84 rows in all, expect several |t| >= 2 by chance):** 4H bearish blocks that swept a nearby high: +0.61% / +1.02% (t 2.4 / 2.5, 169 events, both halves positive) is the only repeat across halves, but it is one row of 84 on a small sample. Bullish grade A on 4H was -1.3% (t -3.0, 50 events).
- **Win rates 28% to 50%**, the same as the random stocks given the same stop and target.
- **Decision:** order blocks are not added to any score, stop or ranking, and not displayed. The 4H "swept high" bearish block is the one lead worth a fresh out-of-sample test when more hourly history exists.

## LuxAlgo's open Smart Money Concepts logic, ported and tested (backtest66.mjs, 2026-12-17)

The library's free "Smart Money Concepts" indicator (Pine Script, CC BY-NC-SA 4.0) was ported to JavaScript (leg/pivot detection with swing length 50 and internal length 5, BOS and CHoCH on a close through the pivot, the internal extra condition, order blocks stored at each break with the ATR(200) high-volatility parsing, high/low mitigation). **The research port is a derivative under a non-commercial, share-alike license and is not in git (`research/pattern-backtest/third_party_luxalgo/` is in `.git/info/exclude`); only this driver and the results are committed. The app's structure readout later adopted the same logic as `worker/luxsmc.js`, with attribution and a NOTICE.md (see below).** `backtest66.mjs` tests the indicator's own events at its default settings against 5 random stocks at the same bar with the same stop and target (1R and 2R, long and short): swing and internal BOS and CHoCH (stop = the opposite pivot level) and order block returns (stop = far edge). Daily 20 years (155,846 signals), 4H and 1H 3 years. Outputs: `backtest66_daily.out`, `_4H.out`, `_1H.out`. Port checks: a synthetic zigzag gives BOS up repeatedly then a CHoCH down at the right bar, and on 40 stocks of hourly bars the counts are plausible (about 11 swing and 92 internal breaks per stock per year).

- **Port fix (2026-12-17):** the first run treated "internal pivot differs from swing pivot" as false whenever no swing pivot existed yet (a steady trend), which silently dropped internal breaks in strong uptrends; corrected to "cannot be the same pivot", and all three runs repeated. Conclusions did not change.
- **No signal beats random stocks.** 72 rows (3 time frames x 6 signal kinds x long/short x 1R/2R): the biggest positives are single-half (4H swing order block returns short +1.26% at 2R, t 2.4, 96 events, first half t 3.3 and second half t 0.5; 1H swing CHoCH short +0.26% / +0.28%, t 1.6 / 1.7, first half only). Nothing reaches |t| 3 in both halves in the positive direction.
- **The repeated results are negative:** daily internal order block returns (long) -0.11% against random (t -3.0, 26,471 events, both halves negative); daily swing CHoCH long -0.51% / -0.59% (t -2.1 / -2.4); 1H swing CHoCH long -0.45% / -0.50% (t -2.7 / -3.0, second half). Buying the indicator's bullish structure breaks or order block returns does worse than random stocks, not better.
- **Win rates equal the random stocks' win rates** within a point or two in almost every row; the apparent daily "wins" (55% to 57% for long structure breaks) come from the market's upward drift, which the random control shares.
- **Decision (2026-12-17):** no edge, but the owner chose to use LuxAlgo's logic for the app's swings, BOS and CHoCH readout instead of our own rules (information only, as before; nothing in the score, stop or ranking reads it). It ships as `worker/luxsmc.js` with LuxAlgo's attribution and license (CC BY-NC-SA 4.0, non-commercial; see NOTICE.md), and our own 20-day breakout stays. Order blocks, equal highs/lows, fair value gaps and premium/discount zones from that indicator are not shown.

## How early do trend-start signals fire? (backtest67.mjs, 2026-12-17)

Question (owner): highlight trend starts quickly so the entry is at a good point. Compared, on 4H and 1H bars (376 S&P 500 stocks, 3 years, price $50+, volume 1M+, 0.02% a side): the app's Supertrend (10,3) flip, faster Supertrends (7,2) and (5,1.5), and CHoCH from LuxAlgo's structure logic (internal and swing, `worker/luxsmc.js`). Lag = how far price has already moved from the trend's origin (lowest low of the prior 40 bars) when the signal fires, in ATR and as a share of the whole move (origin to the best price in the next 40 bars, a hindsight measure); false start = price takes out the origin within 20 bars. Quality = entry next open, stop 2 ATR, target 1R or 2R, against 5 random stocks at the same bar. Outputs: `backtest67_4H.out`, `backtest67_1H.out`.

- **Faster signals are only a little earlier and much noisier.** 4H up-trends: median run already made 4.2 ATR (10,3), 3.6 ATR (7,2), 3.4 ATR (5,1.5); share of the move used 57% / 54% / 53%; false starts 18% / 24% / 27%. 1H is the same (4.3 / 3.7 / 3.5 ATR; 18% / 23% / 26%). Down-trends mirror it.
- **Structure is not earlier.** Internal CHoCH fires as late as the Supertrend (10,3) flip (4.4 ATR, 57% used, 19.5% false starts on 4H); swing CHoCH is the latest (7.5 ATR, 71% used) but rarely fails (about 5%).
- **Entering on any of these signals at the next open has no edge against random stocks** on 4H or 1H, long or short (edges from -0.35% to +0.28%, nearly all |t| under 2; the largest |t| is internal CHoCH long on 4H, -0.22% / -0.35%, t -2.3 / -2.9, negative). Same finding as backtest56: the next open after a flip is not the good entry; the 1-hour pullback limit was.
- **Decision:** no earlier-signal tag or faster Supertrend is added. Getting a better entry price comes from waiting for the pullback (the 4H/1H scan already does), not from detecting the start sooner.
