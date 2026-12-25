# Data

- `results.json`: everything the website shows. Written by `npm run backtest`.
- `runs.json`: one line for every saved run, so a changed result can't hide.
- `picks-history.json`: what each yearly or monthly rule held on every date.
- `prompts.json`: the nine prompts in short, the rule for each, and what the rule leaves out.
- `selftest.json`: how often the tester finds a winner in made-up markets where nothing works.
- `live.json`: Claude's locked answers, one more day after each trading day.
- `members.csv`: S&P 500 members by date, from [fja05680/sp500](https://github.com/fja05680/sp500) (MIT).
- `sectors.csv`: the sector of today's members, taken from [datasets/s-and-p-500-companies](https://github.com/datasets/s-and-p-500-companies), which is made from Wikipedia's "List of S&P 500 companies". This one file is under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
