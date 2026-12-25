> Claude's answer to prompt 2, try 1, saved on 26 December 2026 so it can be scored later. It is a test, not advice. It may contain mistakes. Links were removed.

# Valuation memo: eight US stocks

**26 December 2026.** Verizon is the only one that looks cheap. Apple, Walmart and Caterpillar look expensive. NVIDIA, Amazon, Lilly and Exxon sit within my margin of error.

|Stock|Price (date)|Perpetuity|Exit multiple|DCF value|Gap|Verdict|
|---|---|---|---|---|---|---|
|NVDA|$142.06 (24 Dec, intraday)|$145|$170|$158|+11%|Fairly valued|
|AAPL|$342.43 (23 Dec)|$185|$250|$218|-36%|Overvalued|
|AMZN|$273.24 (23 Dec)|$137|$317|$227|-17%|Fairly valued|
|LLY|$1,315.00 (18 Dec)|$1,106|$1,184|$1,145|-13%|Fairly valued|
|XOM|$159.18 (23 Dec)|$150|$131|$141|-12%|Fairly valued|
|WMT|$123.23 (23 Dec)|$66|$93|$79|-35%|Overvalued|
|CAT|$530.00 (11 Dec)|$319|$425|$372|-30%|Overvalued|
|VZ|$50.11 (18 Dec)|$78|$53|$65|+30%|Undervalued|

DCF value averages the two methods. I call anything within 20% fair, because one point of WACC alone moves these by about 6% to 25%. At 15%, Amazon would be overvalued.

## Method

- **Free cash flow (FCF)** = revenue × operating (EBIT) margin × (1 − tax) − net reinvestment (capital spending and working capital, less depreciation). Tax runs from 17% to 24.5%. Stock pay counts as a cost and interest is excluded, so the trailing (reported) column isn't directly comparable.
- **WACC:** 10-year Treasury at 5.03%, plus beta × 4.5% (my equity premium). Some raw betas are implausibly low (Exxon 0.14), so I pulled all towards 1, within 0.70 to 1.60. I assume debt costs 5.5% before tax (Verizon 6%).
- **Discounting:** mid-year for cash flows and perpetuity, year-end for the exit multiple.
- **Forecasts and exit multiples** are my judgement.

## The models

### 1. NVIDIA: fairly valued

|$B|Trailing|2027|2028|2029|2030|2031|
|---|---|---|---|---|---|---|
|Revenue|362|579|695|729|766|804|
|Growth||60%|20%|5%|5%|5%|
|EBIT margin|66.1%|64%|61%|58%|55%|52%|
|FCF|148.7|241.7|308.9|327.9|325.2|321.4|

WACC 12.1%. Present values: cash flows $1,145B, terminal $2,314B (3.5% perpetual growth) or $2,916B (12x EBITDA), plus net cash $38B, over 24.1B shares.

Margins were 54.1%, 62.4% and 60.4% in the last three fiscal years. Analysts expect 62% yearly growth for three years; I sit well below that from 2028.

**Breaks if:** AI spending falls instead of flattening. Five points less margin throughout gives $143.

### 2. Apple: overvalued

|$B|Trailing|2027|2028|2029|2030|2031|
|---|---|---|---|---|---|---|
|Revenue|479|517|548|576|604|635|
|Growth||8%|6%|5%|5%|5%|
|EBIT margin|33.0%|33%|33.5%|34%|34%|34%|
|FCF|136.1|141.6|152.4|162.4|170.5|179.1|

WACC 9.6%. Present values: cash flows $640B, terminal $2,011B (3.5% perpetual growth) or $2,953B (20x EBITDA), plus net cash $42B, over 14.5B shares.

Analysts expect about 8% growth; I fade it to 5%. Nearly all profit becomes cash.

**Breaks if:** services grow much faster or bond yields drop sharply.

### 3. Amazon: fairly valued, leaning expensive

|$B|Trailing|2027|2028|2029|2030|2031|
|---|---|---|---|---|---|---|
|Revenue|797|925|1,064|1,213|1,358|1,494|
|Growth||16%|15%|14%|12%|10%|
|EBIT margin|13.1%|13%|14%|15.5%|17%|18%|
|FCF|-46.9|-80.8|-31.3|39.4|107.7|160.2|

WACC 10.3%. Present values: cash flows $106B, terminal $1,568B (3.5% perpetual growth) or $3,514B (12x EBITDA), less net debt $191B, over 10.8B shares.

Capital spending of $215B pushed free cash flow negative. I assume it eases relative to sales.

**Breaks if:** spending never eases; five points less margin gives $158. The two methods disagree widely, so confidence is low. I left out its stakes in other companies, having found no value for them.

### 4. Eli Lilly: fairly valued, no bargain

|$B|Trailing|2027|2028|2029|2030|2031|
|---|---|---|---|---|---|---|
|Revenue|86.5|108.1|127.5|144.1|157.1|168.1|
|Growth||25%|18%|13%|9%|7%|
|EBIT margin|51.3%|48%|48%|48%|47.5%|47%|
|FCF|19.7|29.6|38.7|46.6|53.3|58.1|

WACC 8.0%. Present values: cash flows $183B, terminal $846B (3% perpetual growth) or $915B (16x EBITDA), less net debt $44B, over 0.891B shares.

I trim margins for lower drug prices and slow growth as obesity drugs mature.

**Breaks if:** price cuts, a rival pill or patent expiry bite harder. One point more WACC gives $1,022.

### 5. Exxon Mobil: fairly valued

|$B|Trailing|2027|2028|2029|2030|2031|
|---|---|---|---|---|---|---|
|Revenue|388|400|384|376|384|391|
|Growth||3%|-4%|-2%|2%|2%|
|EBIT margin|12.9%|15%|14%|14%|14%|14%|
|FCF|43.0|42.9|38.3|37.5|38.3|39.0|

WACC 8.0%. Present values: cash flows $163B, terminal $469B (2% perpetual growth) or $395B (7x EBITDA), less net debt $22B, over 4.08B shares.

Brent near $91 flatters today's sales, so revenue slips. I assume margins rise above trailing as cheaper barrels come on.

**Breaks if:** oil moves sharply. Five points less margin gives $92.

### 6. Walmart: overvalued

|$B|Trailing|2027|2028|2029|2030|2031|
|---|---|---|---|---|---|---|
|Revenue|745|782|818|854|889|924|
|Growth||5%|4.5%|4.5%|4%|4%|
|EBIT margin|4.5%|4.6%|4.8%|5%|5.2%|5.4%|
|FCF|12.9|14.4|18.8|22.6|26.7|30.1|

WACC 7.9%. Present values: cash flows $91B, terminal $503B (3.5% perpetual growth) or $711B (15x EBITDA), less net debt $68B, over 7.93B shares.

Advertising and membership lift margins by almost a point, already generous.

**Breaks if:** margins climb far past 5.4%, or capital spending falls sooner.

### 7. Caterpillar: overvalued

|$B|Trailing|2027|2028|2029|2030|2031|
|---|---|---|---|---|---|---|
|Revenue|77.8|87.9|96.7|102.5|105.5|108.7|
|Growth||13%|10%|6%|3%|3%|
|EBIT margin|18.8%|19.5%|20.5%|20.5%|20%|19.5%|
|FCF|9.6|10.2|12.9|14.2|14.8|14.8|

WACC 10.4%. Present values: cash flows $52B, terminal $132B (3% perpetual growth) or $181B (12x EBITDA), less net debt $38B, over 0.457B shares.

Power equipment for data centres drives growth, then the cycle cools.

**Breaks if:** data-centre orders keep compounding. Also, much of the $45B debt funds customer loans; I found no split. Removing an illustrative $30B (WACC becomes 11.1%) gives $414, 22% below the price and close to my cut-off.

### 8. Verizon: undervalued

|$B|Trailing|2027|2028|2029|2030|2031|
|---|---|---|---|---|---|---|
|Revenue|139.4|141.5|143.6|145.8|147.9|150.2|
|Growth||1.5%|1.5%|1.5%|1.5%|1.5%|
|EBIT margin|23.4%|23.5%|23.8%|24%|24.3%|24.5%|
|FCF|22.4|27.7|28.0|28.4|28.4|28.3|

WACC 6.5%. Present values: cash flows $121B, terminal $392B (1% perpetual growth) or $288B (7x EBITDA), less net debt $190B, over 4.14B shares.

Depreciation exceeds capital spending today; I close that gap by 2031.

**Breaks if:** cash flow or rates disappoint. One point more WACC gives $54, five points less margin $45.

## Sensitivity: value per share as WACC moves

|Stock|−2 pts|−1 pt|Base|+1 pt|+2 pts|
|---|---|---|---|---|---|
|NVDA|$186|$170|$158|$148|$139|
|AAPL|$272|$241|$218|$200|$186|
|AMZN|$283|$252|$227|$208|$191|
|LLY|$1,592|$1,319|$1,145|$1,022|$928|
|XOM|$183|$158|$141|$127|$117|
|WMT|$116|$93|$79|$70|$63|
|CAT|$467|$413|$372|$339|$311|
|VZ|$104|$81|$65|$54|$46|

## What I couldn't check

- Lilly, Verizon and especially Caterpillar prices are stale.
- I looked up multi-year margins only for NVIDIA. The other seven start from trailing margins, not a proper historical trend.
- Figures come from a data site, not company filings.
- Terminal value dominates every answer, so treat these as ranges.

I'd test the Verizon call hardest, since it depends on a low WACC. This is analysis, not personal financial advice.

Sources: StockAnalysis statistics pages (NVDA, AAPL, AMZN, LLY, XOM, WMT, CAT, VZ); NVIDIA history; Treasury yield and oil; Exxon price; Walmart price.
