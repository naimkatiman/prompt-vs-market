# What changed after the first result

The nine rules were saved before any run on real prices. Everything below was changed after results had been seen, so read it with that in mind. Every saved run, with its results, is in [`data/runs.json`](data/runs.json), and the history of this repository shows each line that changed.

Yearly growth of the seven stock-picking rules, after costs (the S&P 500 grew 14.4%):

| Run (25 Dec 2026, UTC) | 1 | 2 | 4 | 6 | 7 | 8 | 9 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 15:49, first run | 10.8% | 17.6% | 8.5% | 9.1% | 13.0% | 15.6% | 11.0% |
| 16:09, after fixing company accounts | 10.2% | 16.3% | 8.8% | 9.1% | 12.9% | 14.6% | 10.8% |
| 16:44, after fixing spin-offs | 10.2% | 16.3% | 8.8% | 9.1% | 12.9% | 14.6% | 10.7% |
| 17:42, after a second reader's findings | 11.4% | 17.0% | 8.8% | 9.4% | 12.9% | 14.6% | 10.7% |

## 16:09: company accounts

- Some companies file their share count in thousands or millions. Garmin, ConocoPhillips and McDonald's looked almost free, so prompt 2 kept buying them.
- Building costs of power and oil companies are filed under many names and were partly missed. More names were added. **A filter was also added inside rule 2:** a power or oil company whose building costs come out below half its wear and tear is left out.
- Two tickers (EP, CPWR) now belong to other companies. Exxon Mobil, Google and eight others had older accounts under another file number.

## 16:20 to 16:44: spin-offs

The price source counts a few spin-offs twice, like Danaher's in 2016. Our first repair broke four others, so it took three runs.

## 16:55: the pattern check of prompt 9

This changes a sentence, not the result. The first check asked how often a stock's best month in the first half was also its best in the second half: 20% of the time, against 8% by chance. That looks like a pattern, but it is mostly months that were good for nearly all stocks. Compared with the average stock, it is 10%. The site shows both.

## 17:42: a second reader

A fresh reviewer was asked to tear the project apart. It found these mistakes, and we fixed them:

- **Company groups.** Sectors came from the regulator's codes, which put Mastercard among the industrial companies. Today's members now have their usual sector.
- **Prompt 1** gave companies without any debt the worst mark for debt. They now get the best one. Banks get the middle mark, because savers' deposits aren't in their reported debt.
- **Prompt 7** counted dividends over 365 days, so a payday that moved by a week looked like a raise or a cut. It now counts payments.
- **One share class per company.** Google and Fox could be bought twice.
- **Share counts** that are off by more than four times are now dropped (it was thirty).
- **"Ahead of 95% of random picks"** was too easy: a worthless rule got there about one time in four. The check now asks if the lead over the average random copy is bigger than its own ups and downs explain. In made-up markets a worthless rule now passes 12 times in 210.
- **Verdicts.** "Lost to the market" was given for any gap, however small. Losing now has to be more than luck, like winning, and a gap under half a point a year is "no real difference".
- **The live scores** could lose a day's move when a price arrived late, and could count a close that was already known in summer. Both fixed before the first score.
- **The monthly run** could have saved results from prices that had stopped. It now refuses, and it stops for a person when a verdict changes.
