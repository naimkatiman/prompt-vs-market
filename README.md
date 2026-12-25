# Prompt vs Market

**Nine viral "Wall Street" stock prompts, turned into fixed rules and weighed against the market.**

Posts like "Claude can analyze any stock like a Wall Street analyst, here are 10 prompts" get shared a lot. Nobody shows whether they work. This project does, with real prices, trading costs and 1,000 random portfolios for comparison.

**[Open the weighing hall](https://naimkatiman.github.io/trading/prompt-vs-market/)**: nine scales in 3D with one coin for every $1,000. Drag through the years and the coins follow, and what trading costs took lies on the floor. It also works by keyboard, on phones and without 3D.

<!-- results -->
## The results

What $10,000 became from 2012-01-03 to 2026-11-30, after trading costs:

| Prompt | It made | Its opponent made | Verdict |
|---|---:|---:|---|
| 1. Stock screener | $50,267 | $74,105 (S&P 500) | Behind, but it could be luck |
| 2. Cash flow valuation | $103,859 | $74,105 (S&P 500) | Ahead, but it could be luck |
| 3. Risk report | $9,005 | $8,794 (left alone) | Did its job |
| 4. Earnings preview | $35,367 | $74,105 (S&P 500) | Clearly behind the market |
| 5. Portfolio builder | $37,248 | $38,688 (60/40 mix) | No better than a plain mix |
| 6. Chart reader | $37,975 | $74,105 (S&P 500) | Behind, but it could be luck |
| 7. Dividend income | $60,836 | $74,105 (S&P 500) | Behind, but it could be luck |
| 8. Competitor comparison | $76,734 | $74,105 (S&P 500) | No real difference |
| 9. Pattern finder | $45,626 | $74,105 (S&P 500) | Behind, but it could be luck |

Prompt 3 shows $10,000 at the worst moment of a typical year, so a smaller fall is better.
<!-- /results -->

## Try it

You need Node.js 22 or newer and git. There is nothing to install, no key and no account.

```sh
npx -y github:naimkatiman/prompt-vs-market                      # the nine results
npx -y github:naimkatiman/prompt-vs-market lock NVDA MSFT KO    # lock any AI's picks today, on your computer
npx -y github:naimkatiman/prompt-vs-market score                # later: did they beat the S&P 500?
```

## Two different tests

**1. Fixed rules on past prices.** A prompt is not a trading rule, so we wrote one rule for each and show it beside the prompt, with a list of what the rule leaves out. The rules are in [`engine/rules`](engine/rules) and in plain words in [`data/prompts.json`](data/prompts.json). They were saved on 25 December 2026, before the first run on real prices. We corrected mistakes after seeing results, and [CHANGES.md](CHANGES.md) lists each one with what it did to the numbers.

**2. Claude's own answers, from today on.** Ask an AI today what to buy in 2015 and it already knows what happened. So its real answers are only tested forwards. We asked Claude all nine prompts in fresh chats, [locked every answer](picks) on 25 December 2026 at 16:45 UTC, and score them after each trading day. Nothing can be said about them for a long time.

## How the past test works

- **Stocks:** members of the S&P 500 on each day, from [fja05680/sp500](https://github.com/fja05680/sp500).
- **Prices:** Yahoo Finance, on the machine that runs the test. They are not stored or published here.
- **Sectors:** the usual ones for today's members, from Wikipedia's list. For the others, the regulator's industry codes. Both are used for all past years.
- **Company accounts:** [SEC EDGAR](https://www.sec.gov/edgar), yearly figures, each used only from the day after it was filed.
- **Trading:** decided at one day's close, done at the next day's close. Every purchase and every sale costs 0.1%.
- **Random copies:** each rule faces 1,000 copies that trade on the same days, in the same amounts, with stocks drawn at random from the same list.
- **Luck:** we tried 35 versions of the seven stock-picking rules. A lead counts only if the best of 35 worthless rules would match it less than 5% of the time (White's reality check, 12-month blocks, 10,000 draws). A loss is "clearly behind" by the same standard.
- **Two halves:** a rule only "beat the market" if it was also ahead from 2019 on.
- **Prompt 3** doesn't pick stocks. It gets 1,000 random portfolios a year and has to make them fall less. **Prompt 5** is weighed against a plain mix of 60% stocks and 40% bonds.

## What could be wrong

- **Fifteen years is short.** Prompt 2 would need to lead by about 10 points a year to rule out luck. "None clearly beat the market" doesn't mean that none can. In 12 made-up markets where good companies really did better, the tester confirmed only 6 of 84 rules.
- **"Ahead, but it could be luck" is weak evidence.** In 30 made-up markets where nothing works, 27% of the rules got that label. Two of 210 passed as winners.
- **Missing dead companies.** Free prices no longer cover many companies that were bought or went bankrupt. In 2012 that is more than a quarter of the index. The stocks we do have, held equally, did about 1 point a year better than a real fund with the full list. It matters most for prompt 2, which buys cheap, troubled companies.
- **Prompt 4 knows the report date.** It buys five days before the day a report really came out. Companies usually announce the date earlier, but we can't check each one.
- **Missing debt reads as no debt.** A company whose debt we can't read looks cheaper than it is.
- **The rules are one reading of each prompt.** Another could do better or worse.
- **Not fully blind.** The rules were written in 2026, by an AI that knows how these years went.
- **Company accounts are messy.** We fixed the mistakes we found and wrote them down. There may be more.
- **No taxes**, and trades always get the closing price.

## Run the whole test yourself

```sh
git clone https://github.com/naimkatiman/prompt-vs-market && cd prompt-vs-market
npm run download    # prices and accounts, about 10 minutes, kept in .cache
npm run backtest    # about 5 minutes, writes data/results.json
npm test
npm run build && npm start
```

`npm run selftest` runs all the rules in made-up markets where nothing works, and fails when the tester finds winners there. The last long run is in [`data/selftest.json`](data/selftest.json).

A GitHub job runs the past test again each month, and another scores the locked picks after each US trading day. Neither saves anything when a check fails, and the monthly one stops for a person when a verdict changes. The website is a copy made by hand with `npm run build`, but it reads the daily scores from here.

## Not advice

This is a study of prompts, not investment advice. Past results don't predict the future, and you can lose money in stocks. The firms named in the prompts, and Anthropic, have no part in this project.

MIT licence, except [`data/sectors.csv`](data/README.md), which comes from Wikipedia and is CC BY-SA 4.0. Three.js is MIT. The typefaces, Bodoni Moda and Hanken Grotesk, use the SIL Open Font License.
