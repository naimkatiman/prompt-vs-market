// Writes the website to dist/. All words and final numbers are in the HTML, so the page reads without 3D or scripts.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import {
  flatScale,
  race,
  money,
  pct,
  points,
  station,
  tilt,
  verdict,
  yearly,
  monthName,
  START,
} from '../site/shared.js'

const read = p => JSON.parse(readFileSync(p, 'utf8'))
const real = existsSync('data/results.json') && !process.argv.includes('--sample')
const r = read(real ? 'data/results.json' : '.cache/sample.json')
const { prompts } = read('data/prompts.json')
const live = existsSync('data/live.json') ? read('data/live.json') : null
const locks = existsSync('picks/index.json') ? read('picks/index.json') : null
const REPO = 'https://github.com/naimkatiman/prompt-vs-market',
  SITE = 'https://naimkatiman.github.io/trading/prompt-vs-market/'
// Links into the repository stay hidden until the page sees that everyone can open it
const code = x => `<div class="code"${process.argv.includes('--public') ? '' : ' hidden'}>${x}</div>`
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const words = n => ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][n]

const all = prompts.map(info => ({ info, s: station(info, r), v: verdict(info, r) }))
const pickers = all.filter(x => x.info.kind === 'picks')
const count = (...keys) => pickers.filter(x => keys.includes(x.v.key)).length
const yearsSpan = `${r.months[0].slice(0, 4)} to ${r.months.at(-1).slice(0, 4)}`

const headline =
  count('beat') === 0
    ? 'Nine viral AI stock prompts. None clearly beat the market.'
    : `Nine viral AI stock prompts. ${words(count('beat'))} clearly beat the market.`
const tick = (ok, yes, no) => `<li class="${ok ? 'yes' : 'no'}">${ok ? yes : no}</li>`

function answer({ info, s }) {
  const end = [s.mine.at(-1), s.market.at(-1)]
  if (info.kind === 'risk') {
    const y = s.data,
      equal = r.risk.at(-1).years,
      better = y.filter(x => x.after > x.before).length,
      m = (list, k) => {
        const v = list.map(x => x[k]).sort((a, b) => a - b),
          n = v.length
        return (v[(n - 1) >> 1] + v[n >> 1]) / 2
      }
    const mean = k => y.reduce((a, x) => a + x[k], 0) / y.length,
      less = mean('smaller')
    return {
      big: `The typical portfolio fell less in ${better} of ${y.length} years.`,
      more: `In a typical year its worst fall was ${pct(-m(y, 'after'))}, against ${pct(-m(y, 'before'))} if left alone. Still, ${pct(1 - less, 0)} of the portfolios fell more after its advice, and splitting the money into ten equal parts, with no analysis at all, gave ${pct(-m(equal, 'after'))}.`,
      deep: `It earned ${pct(mean('endAfter'))} a year on average, against ${pct(mean('endBefore'))} for the portfolio left alone. Its stress test named a fall that should come 1 year in 20. That fall came 1 time in ${Math.round(1 / mean('broke'))}, mostly in two bad years, so the test may be too calm.`,
    }
  }
  if (info.kind === 'portfolio') {
    const { short, long } = s.data
    return {
      big: `$10,000 became ${money(end[0])}. In a plain mix of 60% stocks and 40% bonds it became ${money(end[1])}.`,
      more: `Since ${long.from.slice(0, 4)}, which includes the 2008 crash, it grew ${pct(long.main.yearly)} a year with a worst fall of ${pct(-long.main.drop, 0)}. The plain mix grew ${pct(long.plain.yearly)}, with ${pct(-long.plain.drop, 0)}.`,
      deep: `From ${short.from.slice(0, 4)} on, its worst fall was ${pct(-short.main.drop, 0)}, against ${pct(-short.plain.drop, 0)}. It counts as better only if it earned more for the same ups and downs, both since ${short.from.slice(0, 4)} and since ${long.from.slice(0, 4)}.`,
    }
  }
  const p = s.data,
    gap = p.yearly - r.market.yearly
  const extra =
    {
      2: gap > 0 ? fragile(gap) : '',
      4: `It made ${p.facts.trades?.toLocaleString('en-US')} short trades. The coins on the floor are what trading costs took. Try it with free trades:`,
      6: `It made ${p.facts.trades?.toLocaleString('en-US')} trades. The coins on the floor are what trading costs took.`,
      7: p.facts.cuts
        ? `${pct(p.facts.cuts.picks, 0)} of its picks cut their dividend within a year, against ${pct(p.facts.cuts.all, 0)} of all dividend payers.`
        : '',
      8: '',
      9: p.facts.repeats
        ? `A stock's best month so far stayed its best ${pct(p.facts.repeats.monthAgainst.share, 0)} of the time. Pure chance gives 8%.`
        : '',
    }[info.id] ?? ''
  const deep =
    {
      2: p.facts.verdicts ? verdictGap(p.facts.verdicts) : '',
      9: p.facts.repeats
        ? `Best months are compared with the average stock in the same month. Without that comparison the share is ${pct(p.facts.repeats.month.share, 0)}, because some months were good for nearly all stocks. A stock's best weekday stayed its best ${pct(p.facts.repeats.weekday.share, 0)} of the time, and chance gives 20%.`
        : '',
    }[info.id] ?? ''
  return {
    big: `$10,000 became ${money(end[0])}. The same money in the S&P 500 became ${money(end[1])}.`,
    more: `It grew ${pct(p.yearly)} a year, the market ${pct(r.market.yearly)}. Its worst fall on the way was ${pct(-p.drop, 0)}, the market's ${pct(-r.market.drop, 0)}. ${extra}`.trim(),
    deep,
  }
}

// Among all the companies it valued, did the cheapest fifth do better than the dearest fifth?
function verdictGap(f) {
  const d = f[4] - f[0]
  return Math.abs(d) < 0.02
    ? 'Yet across all the companies it valued, the most undervalued fifth did no better over the next year than the most overvalued fifth.'
    : `Across all the companies it valued, the most undervalued fifth did ${points(d, 0)} ${d > 0 ? 'better' : 'worse'} over the next year than the most overvalued fifth.`
}
// Cheap companies are the ones that fail, and failed companies are missing from free prices. How many would wipe out the lead?
function fragile(gap) {
  const share = gap / (1 + r.market.yearly)
  return `Failed companies are missing from free price data, and this rule buys cheap, troubled ones. If one more pick in ${Math.round(1 / share)} had gone to zero, the lead would be gone.`
}

function luckBars(p) {
  const at = x => START * (1 + x) ** (r.months.length / 12),
    v = p.copies.map(at),
    mine = at(p.yearly),
    lo = Math.min(v[0], mine),
    hi = Math.max(v[Math.floor(v.length * 0.995)], mine),
    n = 36,
    w = (hi - lo) / n || 1
  const bins = new Array(n).fill(0)
  for (const x of v) bins[Math.min(n - 1, Math.floor((x - lo) / w))]++
  const most = Math.max(...bins),
    X = x => ((x - lo) / (hi - lo)) * 320
  return `<figure class="luck"><figcaption>${p.beats >= 0.995 ? 'Better than nearly all' : p.beats < 0.005 ? 'Worse than nearly all' : `Better than ${pct(p.beats, 0)}`} of ${r.randoms.toLocaleString('en-US')} portfolios with random stocks</figcaption>
<svg viewBox="0 0 320 62" role="img" aria-label="How the random portfolios ended, from ${money(lo)} to ${money(hi)}. This prompt ended at ${money(mine)}.">${bins.map((b, k) => (b ? `<rect x="${(k * 320) / n + 0.75}" y="${46 - (b / most) * 40}" width="${320 / n - 1.5}" height="${(b / most) * 40}" rx="1.5"><title>${b} ended between ${money(lo + k * w)} and ${money(lo + (k + 1) * w)}</title></rect>` : '')).join('')}<path d="M${X(mine).toFixed(1)} 2V46" class="me"/><circle cx="${X(mine).toFixed(1)}" cy="4" r="4" class="me"/><text x="0" y="60">${money(lo)}</text><text x="320" y="60" text-anchor="end">${money(hi)}</text></svg></figure>`
}

const covers = c =>
  `<ul class="covers">${c.map(([name, how, note]) => `<li class="${how}"><b>${esc(name)}</b> <span>${{ yes: 'tested', part: 'in part', no: 'not tested' }[how]}</span>${note ? ` <i>${esc(note)}</i>` : ''}</li>`).join('')}</ul>`
const chain = (label, open, body) => `<details${open ? ' open' : ''}><summary>${label}</summary>${body}</details>`

const dial = name =>
  `<fieldset class="dial"><legend>Cost of each trade</legend>${[
    [0, 'Free'],
    [0.001, '0.1%'],
    [0.0025, '0.25%'],
  ]
    .map(
      ([c, l]) =>
        `<label><input type="radio" name="${name}" value="${c}"${c === r.cost ? ' checked' : ''}><span>${l}</span></label>`,
    )
    .join('')}</fieldset>`

const stations = all
  .map(({ info, s, v }) => {
    const a = answer({ info, s }),
      p = s.data,
      picks = info.kind === 'picks',
      still = race(s, 400, 192)
    return `<section class="station ${info.id % 2 ? 'left' : 'right'}" id="p${info.id}" data-stop="${info.id}" aria-labelledby="h${info.id}">
<div class="card">
<p class="which">Prompt ${info.id} of 9</p>
<h2 id="h${info.id}">${esc(info.short)}</h2>
<p class="asks">“${esc(info.title)}”</p>
<div class="plain">${flatScale(tilt(s.mine.at(-1), s.market.at(-1)))}</div>
<p class="verdict ${v.key}">${v.word}</p>
<p class="big">${a.big}</p>
<p>${a.more}</p>
${info.id === 4 ? `${dial('cost4')}<p class="at" role="status"></p>` : ''}
<div class="race" data-race="${info.id}"><svg viewBox="0 0 400 192" aria-hidden="true">${still.pic}</svg></div>
${info.id === 1 ? '<p class="hint">Drag along the chart, and the scale follows.</p>' : info.worst || info.kind === 'risk' ? '<p class="hint">Each point is $10,000 at the worst moment of that year. Here one coin is $100.</p>' : ''}
${chain('How we tested it', false, `<p><b>What the prompt asks.</b> ${esc(info.asks)}</p><p><b>Our rule.</b> ${esc(info.rule)}</p>${a.deep ? `<p><b>Also.</b> ${a.deep}</p>` : ''}${picks ? `<ul class="checks">${tick(p.held, `Ahead since ${r.split.slice(0, 4)}`, `Behind since ${r.split.slice(0, 4)}`)}${tick(p.beatsRandom, 'Better than random picks, by more than luck', p.beats >= 0.95 ? 'Ahead of most random picks, but a rule that always leans one way often gets there by luck' : 'Not better than random picks')}${tick(p.beyondLuck, 'Too far ahead to be luck', p.ahead ? 'The lead could be luck' : p.verdict === 'lost' ? 'Too far behind to be bad luck' : 'The gap could be bad luck')}</ul>${luckBars(p)}<p>${versions(p)} ${needs(p)}</p>` : ''}${covers(info.covers)}`)}
</div></section>`
  })
  .join('\n')

function needs(p) {
  return `With ${Math.round(r.months.length / 12)} years of data, only a lead of about ${points(p.luck.needed, 0)} a year would rule out luck.`
}
function versions(p) {
  const over = p.variants.filter(x => x.yearly > r.market.yearly).length,
    n = p.variants.length,
    list = p.variants.map(x => `${x.name.toLowerCase()} ${pct(x.yearly)}`).join(', ')
  return `<b>Other versions.</b> ${over === 0 ? `None of the ${n} others beat` : over === n ? `All ${n} others beat` : `${words(over)} of the ${n} others beat`} the market's ${pct(r.market.yearly)} a year: ${list}.`
}

const rows = all
  .map(
    ({ info, s, v }) =>
      `<tr data-row="${info.id}"><th scope="row"><a href="#p${info.id}">${flatScale(tilt(s.mine.at(-1), s.market.at(-1)))}<span>${esc(info.short)}</span></a></th><td data-k="mine" data-label="Prompt">${money(s.mine.at(-1))}</td><td data-k="market" data-label="${info.kind === 'picks' ? 'S&amp;P 500' : s.otherShort[0].toUpperCase() + s.otherShort.slice(1)}">${money(s.market.at(-1))}</td><td data-k="word"><span class="tag ${v.key}">${v.word}</span></td></tr>`,
  )
  .join('')
const kind = (r.equal.list - r.equal.fund) * 100

const html = readFileSync('site/index.html', 'utf8').replace(
  /\{\{(\w+)\}\}/g,
  (_, k) =>
    ({
      headline,
      heroScale: flatScale(tilt(all[0].s.mine.at(-1), all[0].s.market.at(-1))),
      stations,
      rows,
      repo: REPO,
      site: SITE,
      summary: `People share prompts that tell an AI to act like a Wall Street analyst. We turned nine of them into fixed rules and gave each $10,000 of play money in ${r.months[0].slice(0, 4)}. ${tally()}`,
      end: money(all[0].s.market.at(-1)),
      dial: dial('cost'),
      result: tally(),
      sample: real
        ? ''
        : '<p class="sample"><b>Made-up numbers.</b> This copy shows invented prices until the first real run.</p>',
      marketYear: pct(r.market.yearly),
      tries: r.tries,
      randoms: r.randoms.toLocaleString('en-US'),
      from: monthName(r.months[0]),
      to: monthName(r.months.at(-1)),
      rules: new Date(r.rules).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      equalYear: pct(r.equal.fund),
      covered: `${Math.min(...r.covered.map(c => c.priced / c.members)) < 1 ? pct(r.covered[0].priced / r.covered[0].members, 0) : '100%'}`,
      coveredNow: pct(r.covered.at(-1).priced / r.covered.at(-1).members, 0),
      coverYear: r.covered[0].year,
      kindness: `${kind >= 0 ? points(kind / 100) + ' a year better' : points(kind / 100) + ' a year worse'}`,
      live: liveBlock(),
      codeLink: code(`<p class="links"><a class="go" href="${REPO}">Read the code and run it yourself</a></p>`),
      moved: moved(),
      needed: points(Math.min(...pickers.map(x => x.s.data.luck.needed)), 0),
      selftest: selfTest(),
      description: esc(
        `${headline} Nine viral “Wall Street” stock prompts, tested as fixed rules on US stocks from ${yearsSpan}.`,
      ),
    })[k] ?? '',
)

function tally() {
  const a = count('beat', 'even'),
    l = count('level'),
    b = count('behind', 'lost'),
    clearly = count('lost')
  const parts = [
    a &&
      `${words(a).toLowerCase()} ended ahead of the market${count('beat') ? '' : ', but not by enough to rule out luck'}`,
    l && `${words(l).toLowerCase()} ended level`,
    b &&
      `${words(b).toLowerCase()} ended behind${clearly ? `, ${clearly === b ? 'all' : words(clearly).toLowerCase()} of them clearly` : ''}`,
  ].filter(Boolean)
  return `Of the seven that pick stocks, ${parts.join('; ')}.`
}
// How far the fixes moved the results, from the first saved run to the last
function moved() {
  const runs = read('data/runs.json'),
    a = runs[0].prompts,
    b = runs.at(-1).prompts
  return pickers
    .map(({ info }) => ({ id: info.id, a: a[info.id][1], b: b[info.id][1] }))
    .filter(x => Math.abs(x.b - x.a) >= 0.005)
    .map(x => `prompt ${x.id} went from ${pct(x.a)} to ${pct(x.b)} a year`)
    .join(', ')
    .replace(/, (?=[^,]*$)/, ' and ')
}
function selfTest() {
  const t = existsSync('data/selftest.json') && read('data/selftest.json').find(x => !x.edge)
  if (!t) return ''
  const won = t.verdicts.beat ?? 0
  return `We also ran the whole test in ${t.seeds} made-up markets where nothing works. ${won ? `${won} of ${t.tests} rules passed as a winner` : `None of the ${t.tests} rules passed as a winner`}, but ${pct((t.verdicts.unproven ?? 0) / t.tests, 0)} ended “ahead, but it could be luck”. So that label is weak evidence.`
}
function liveBlock() {
  if (!locks)
    return '<p>The first set of answers will be locked before the market opens again. Nothing has been scored.</p>'
  const lock = read(`picks/${locks.latest}.json`),
    at = new Date(lock.locked),
    say = o => at.toLocaleString('en-GB', { timeZone: 'UTC', ...o })
  const hope = {
    beat: 'Does it beat the S&amp;P 500?',
    trail: 'Does it trail the S&amp;P 500?',
    'fall less': 'Does its worst fall stay smaller than if left alone?',
    match: 'Only followed',
    income: 'Only followed',
  }
  const aside = { '6-buy': 'It said to buy on a dip. We buy at the first close.' }
  const list = lock.baskets
    .map(
      b =>
        `<tr data-basket="${b.id}" data-hope="${b.expect ?? ''}"${b.against ? ` data-than="${b.against}"` : ''}><th scope="row">${b.prompt}. ${esc(b.name)}<small>${b.stocks.map(([t]) => t).join(', ')}</small></th><td>${hope[b.expect] ?? 'Compared with the one above'}${aside[b.id] ? ` ${aside[b.id]}` : ''}</td><td data-score>not yet</td></tr>`,
    )
    .join('')
  return `<p>So we asked Claude all nine prompts in fresh chats and locked every answer on ${say({ day: 'numeric', month: 'long', year: 'numeric' })} at ${say({ hour: '2-digit', minute: '2-digit' })} UTC. We follow each one from the next closing price and never touch it again.</p>
<p class="big" id="live" role="status">The first score comes after the second closing price.</p>
${locks.same.map(x => `<p>${esc(x.text)}</p>`).join('')}
${chain(`All ${lock.baskets.length} locked baskets`, false, `<div class="scroll"><table class="locks"><thead><tr><th scope="col">Basket</th><th scope="col">What we check</th><th scope="col">So far</th></tr></thead><tbody>${list}</tbody></table></div><p>Several baskets hold the same stocks, so they aren't separate tests.</p>${code(`<p>The full answers are <a href="${REPO}/tree/main/picks">in the repository</a>.</p>`)}`)}
${code(chain('Lock an answer of your own', false, `<p>Ask any AI for stocks, then lock them on your own computer. It needs Node.js 22, no key and no account.</p><pre><code>npx -y github:naimkatiman/prompt-vs-market lock NVDA KO</code></pre><p>Run the same line with <code>score</code> later to see if they beat the S&amp;P 500.</p>`))}`
}

mkdirSync('dist/data', { recursive: true })
for (const f of [
  'style.css',
  'app.js',
  'scene.js',
  'shared.js',
  'three.js',
  'fonts',
  'icon.svg',
  'og.jpg',
  'licences.txt',
])
  if (existsSync(`site/${f}`)) cpSync(`site/${f}`, `dist/${f}`, { recursive: true })
writeFileSync('dist/index.html', html)
writeFileSync('dist/data/results.json', JSON.stringify(r))
writeFileSync(
  'dist/data/prompts.json',
  JSON.stringify({ prompts: prompts.map(({ id, short, kind }) => ({ id, short, kind })) }),
)
if (live) cpSync('data/live.json', 'dist/data/live.json')
if (locks) cpSync('picks/index.json', 'dist/data/locks.json')
console.log(`dist/ written with ${real ? 'real' : 'MADE-UP'} results`)
