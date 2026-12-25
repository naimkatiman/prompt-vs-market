# What changed after the first result

The nine rules were saved before any run on real prices. After the first run we looked for data mistakes, because a rule that beats every random copy of itself is more likely to be a bug than a discovery. We found some. The rules were not touched. Every saved run is listed in [`data/runs.json`](data/runs.json).

| When (UTC) | What was wrong | What it did |
|---|---|---|
| 25 Dec 2026, 15:49 | First run. | Prompt 2 showed 17.6% a year, prompt 8 showed 15.6%, prompt 1 showed 10.8%. |
| 25 Dec 2026, 16:09 | Some companies file their share count in thousands or millions. Garmin, ConocoPhillips and McDonald's looked almost free, so prompt 2 kept buying them. Power and oil companies' building costs were partly missed. Two tickers (EP, CPWR) now belong to other companies. Exxon Mobil and Google had older accounts under another file number. | Prompt 2 fell to 16.3%, prompt 8 to 14.6%, prompt 1 to 10.2%. |
| 25 Dec 2026, 16:20 to 17:00 | The price source counts a few spin-offs twice (Danaher, 2016). Our first repair broke four others, so it took three runs. | No result moved by more than 0.3 points. |
