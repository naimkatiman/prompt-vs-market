# Locked picks

A model asked today about past dates may already know what happened. So Claude's own answers are only tested forwards.

- `2026-12-26.json` holds what each answer named, with weights, and the time it was locked. It is never edited. The lock was made on 25 December 2026 at 16:45 UTC, which is 26 December in Malaysia. A change would show in the history of this repository and in GitHub's own log of the push.
- `2026-12-26-answers/` holds the full answers. They are a test, not advice, and contain mistakes.
- `prompts-2026-12-26.json` holds the line we filled in for each prompt and a fingerprint of the exact text used.

How it was done: each answer came from a fresh chat that was given only the prompt, with web search. Prompt 1 was asked three times, and prompts 5, 7 and 8 twice, to see if the answers repeat. The eight stocks for prompts 2, 6 and 9 and the six companies for prompt 4 were chosen before any answer was seen. No answer was thrown away.

Scoring: every basket is bought at the first closing price after the lock, pays 0.1%, and is then left alone. Limits and stops named in an answer are not followed: where it says to buy on a dip, we still buy at the first close. [`data/live.json`](../data/live.json) gets one more day after each trading day, once every price is in. A saved day is never changed. A stock that stops trading keeps its last worth as cash.
