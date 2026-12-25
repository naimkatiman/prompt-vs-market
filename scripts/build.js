// Writes the website to dist/. All words and final numbers are in the HTML, so the page reads without 3D or scripts.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { flatScale, money, pct, points, station, tilt, verdict, yearly, monthName, START } from '../site/shared.js'

const read = p => JSON.parse(readFileSync(p, 'utf8'))
const real = existsSync('data/results.json') && !process.argv.includes('--sample')
const r = read(real ? 'data/results.json' : '.cache/sample.json')
const { prompts } = read('data/prompts.json')
const live = existsSync('data/live.json') ? read('data/live.json') : null
const locks = existsSync('picks/index.json') ? read('picks/index.json') : null
const REPO = 'https://github.com/naimkatiman/prompt-vs-market', SITE = 'https://naimkatiman.github.io/trading/prompt-vs-market/'
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const words = n => ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][n]

const all = prompts.map(info => ({ info, s: station(info, r), v: verdict(info, r) }))
const pickers = all.filter(x => x.info.kind === 'picks')
const won = pickers.filter(x => x.v.key === 'beat'), ahead = pickers.filter(x => x.v.key === 'even'), lost = pickers.filter(x => x.v.key === 'lost')
const yearsSpan = `${r.months[0].slice(0, 4)} to ${r.months.at(-1).slice(0, 4)}`

const headline = won.length === 0 ? 'None of the nine clearly beat the market.' : won.length === 1 ? 'One of the nine clearly beat the market.' : `${words(won.length)} of the nine clearly beat the market.`
const tick = (ok, label) => `<li class="${ok ? 'yes' : 'no'}"><span aria-hidden="true">${ok ? '✓' : '✕'}</span><b class="sr">${ok ? 'Yes:' : 'No:'}</b> ${label}</li>`

function answer({ info, s }) {
  const end = [s.mine.at(-1), s.market.at(-1)]
  if (info.kind === 'risk') {
    const y = s.data, better = y.filter(x => x.after > x.before).length, m = k => y.map(x => x[k]).sort((a, b) => a - b)[y.length >> 1]
    const mean = k => y.reduce((a, x) => a + x[k], 0) / y.length
    const broke = y.reduce((a, x) => a + x.broke, 0) / y.length
    return { big: `In ${better} of ${y.length} years its version fell less.`, more: `The typical worst fall in a year went from ${pct(-m('before'), 0)} to ${pct(-m('after'), 0)}. The size of fall it gave a 1 in 20 chance ${broke < 0.004 ? 'almost never came' : `came 1 time in ${Math.round(1 / broke)}`}, so its stress test ${broke > 0.07 ? 'was too calm' : broke < 0.03 ? 'was too gloomy' : 'was about right'}. It earned ${pct(mean('endAfter'))} a year on average, against ${pct(mean('endBefore'))} for the portfolio left alone.` }
  }
  if (info.kind === 'portfolio') {
    const { short, long } = s.data
    return { big: `$10,000 became ${money(end[0])}. A plain 60/40 mix made ${money(end[1])}.`, more: `Its worst fall was ${pct(-short.main.drop, 0)}, against ${pct(-short.plain.drop, 0)}. Since ${long.from.slice(0, 4)}, which includes the 2008 crash, it earned ${pct(long.main.yearly)} a year with a worst fall of ${pct(-long.main.drop, 0)}. The plain mix earned ${pct(long.plain.yearly)} with ${pct(-long.plain.drop, 0)}.` }
  }
  const p = s.data, gap = p.yearly - r.market.yearly
  const extra = {
    1: '', 2: p.facts.verdicts ? `${verdictGap(p.facts.verdicts)} ${fragile(gap, 20)}` : '',
    4: `It made ${p.facts.trades?.toLocaleString('en-US')} plays.`, 6: `It made ${p.facts.trades?.toLocaleString('en-US')} trades, and trading costs alone took ${points(p.traded * r.cost)} a year.`,
    7: p.facts.cuts ? `${pct(p.facts.cuts.picks, 0)} of its picks cut their dividend within a year, ${pct(p.facts.cuts.picks, 0) === pct(p.facts.cuts.all, 0) ? 'the same as all dividend payers' : `against ${pct(p.facts.cuts.all, 0)} of all dividend payers`}. So the income was no safer.` : '', 8: '',
    9: p.facts.repeats ? `A stock's best weekday stayed its best ${pct(p.facts.repeats.weekday.share, 0)} of the time. Chance alone gives 20%. ${p.facts.repeats.monthAgainst ? `Its best month, compared with other stocks, stayed its best ${pct(p.facts.repeats.monthAgainst.share, 0)} of the time. Chance gives 8%.` : ''}` : '',
  }[info.id]
  return { big: `$10,000 became ${money(end[0])}. The S&P 500 made ${money(end[1])}.`, more: `That is ${points(gap)} a year ${gap < 0 ? 'less' : 'more'}, after trading costs. ${extra}`.trim() }
}

// Among all the companies it valued, did the cheapest fifth do better than the dearest fifth?
function verdictGap(f) {
  const d = f[4] - f[0]
  return Math.abs(d) < 0.02 ? 'Yet across all the companies it valued, the most undervalued fifth did no better over the next year than the most overvalued fifth.' : `Across all the companies it valued, the most undervalued fifth did ${points(d, 0)} ${d > 0 ? 'better' : 'worse'} over the next year than the most overvalued fifth.`
}
// Cheap companies are the ones that fail, and failed companies are missing from free prices. How many would wipe out the lead?
function fragile(gap, n) {
  if (gap <= 0) return ''
  const years = (1 + r.market.yearly) / (gap * n)
  return `It buys cheap, troubled companies, and those are the ones missing from free price data. One extra pick going to zero every ${years < 1.5 ? 'year' : `${Math.round(years)} years`} would erase the lead.`
}

function luckBars(p) {
  const at = x => START * (1 + x) ** (r.months.length / 12), v = p.copies.map(at), mine = at(p.yearly), lo = Math.min(v[0], mine), hi = Math.max(v[Math.floor(v.length * 0.995)], mine), n = 36, w = (hi - lo) / n || 1
  const bins = new Array(n).fill(0)
  for (const x of v) bins[Math.min(n - 1, Math.floor((x - lo) / w))]++
  const most = Math.max(...bins), X = x => ((x - lo) / (hi - lo)) * 320
  return `<figure class="luck"><figcaption>${p.beats >= 0.995 ? 'Better than nearly all' : p.beats < 0.005 ? 'Worse than nearly all' : `Better than ${pct(p.beats, 0)}`} of ${r.randoms.toLocaleString('en-US')} portfolios with random stocks</figcaption>
<svg viewBox="0 0 320 62" role="img" aria-label="How the random portfolios ended, from ${money(lo)} to ${money(hi)}. This prompt ended at ${money(mine)}.">${bins.map((b, k) => (b ? `<rect x="${(k * 320) / n + 0.75}" y="${46 - (b / most) * 40}" width="${320 / n - 1.5}" height="${(b / most) * 40}" rx="1.5"><title>${b} ended between ${money(lo + k * w)} and ${money(lo + (k + 1) * w)}</title></rect>` : '')).join('')}<path d="M${X(mine).toFixed(1)} 2V46" class="me"/><circle cx="${X(mine).toFixed(1)}" cy="4" r="4" class="me"/><text x="0" y="60">${money(lo)}</text><text x="320" y="60" text-anchor="end">${money(hi)}</text></svg></figure>`
}

const covers = c => `<ul class="covers">${c.map(([name, how, note]) => `<li class="${how}"><b>${esc(name)}</b> <span>${{ yes: 'tested', part: 'in part', no: 'not tested' }[how]}</span>${note ? ` <i>${esc(note)}</i>` : ''}</li>`).join('')}</ul>`
const chain = (label, open, body) => `<details${open ? ' open' : ''}><summary>${label}</summary>${body}</details>`

const stations = all.map(({ info, s, v }) => {
  const a = answer({ info, s }), p = s.data, picks = info.kind === 'picks', angle = tilt(s.mine.at(-1), s.market.at(-1))
  return `<section class="station ${info.id % 2 ? 'right' : 'left'}" id="p${info.id}" data-stop="${info.id}" aria-labelledby="h${info.id}">
<div class="card">
<p class="which">Prompt ${info.id}</p>
<h2 id="h${info.id}">${esc(info.short)}</h2>
<p class="asks">“${esc(info.title)}”. ${esc(info.asks)}</p>
<div class="plain">${flatScale(angle)}</div>
<p class="verdict ${v.key}">${v.word}</p>
<p class="big">${a.big}</p>
<p>${a.more}</p>
<div class="race" data-race="${info.id}"></div>
${picks ? `<ul class="checks">${tick(p.ahead, 'Ahead of the market')}${tick(p.beatsRandom, 'Ahead of 95% of random picks')}${tick(p.held, `Ahead since ${r.split.slice(0, 4)}`)}${tick(p.beyondLuck, 'Too big to be luck')}</ul>${luckBars(p)}` : ''}
${chain('The exact rule we tested', false, `<p>${esc(info.rule)}</p>${covers(info.covers)}${picks ? `<p class="also">We also tried ${p.variants.length} other versions. ${versions(p)}</p>` : ''}`)}
</div></section>`
}).join('\n')

function versions(p) {
  const over = p.variants.filter(x => x.yearly > r.market.yearly).length, list = p.variants.map(x => `${x.name.toLowerCase()}: ${pct(x.yearly)} a year`).join('; ')
  return `${over === 0 ? 'None' : words(over)} beat the S&P 500's ${pct(r.market.yearly)}. ${list[0].toUpperCase() + list.slice(1)}.`
}

const rows = all.map(({ info, s, v }) => `<tr data-row="${info.id}"><th scope="row"><a href="#p${info.id}">${flatScale(tilt(s.mine.at(-1), s.market.at(-1)))}<span>${esc(info.short)}</span></a></th><td data-k="mine" data-label="Prompt">${money(s.mine.at(-1))}</td><td data-k="market" data-label="${info.kind === 'picks' ? 'S&amp;P 500' : s.otherShort[0].toUpperCase() + s.otherShort.slice(1)}">${money(s.market.at(-1))}</td><td><span class="tag ${v.key}">${v.word}</span></td></tr>`).join('')
const kind = (r.equal.list - r.equal.fund) * 100

const html = readFileSync('site/index.html', 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => ({
  headline, stations, rows, repo: REPO, site: SITE,
  summary: `We turned nine viral “Wall Street” prompts into fixed rules and ran them on real US stock prices from ${yearsSpan}, after trading costs. ${tally()}`,
  sample: real ? '' : '<p class="sample"><b>Made-up numbers.</b> This copy shows invented prices until the first real run.</p>',
  marketYear: pct(r.market.yearly), tries: r.tries, randoms: r.randoms.toLocaleString('en-US'), from: monthName(r.months[0]), to: monthName(r.months.at(-1)), rules: new Date(r.rules).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), equalYear: pct(r.equal.fund),
  covered: `${Math.min(...r.covered.map(c => c.priced / c.members)) < 1 ? pct(r.covered[0].priced / r.covered[0].members, 0) : '100%'}`, coveredNow: pct(r.covered.at(-1).priced / r.covered.at(-1).members, 0), coverYear: r.covered[0].year,
  kindness: `${kind >= 0 ? points(kind / 100) + ' a year better' : points(kind / 100) + ' a year worse'}`,
  live: liveBlock(), description: esc(`${headline} Nine viral “Wall Street” stock prompts, tested as fixed rules on US stocks from ${yearsSpan}.`),
})[k] ?? '')

function tally() {
  const say = (n, w) => (n ? `${words(n)} ${w}` : '')
  return `Of the seven that pick stocks, ${[say(lost.length, 'lost to the market'), say(ahead.length, 'came out ahead without passing every check'), say(won.length, 'passed every check')].filter(Boolean).join(', ').replace(/^./, c => c.toLowerCase()).replace(/, (?=[^,]*$)/, ' and ').replace(/ (One|Two|Three|Four|Five|Six|Seven)/g, x => x.toLowerCase())}.`
}
function liveBlock() {
  if (!locks) return '<p>The first set of answers will be locked before the market opens again. Nothing has been scored.</p>'
  const lock = read(`picks/${locks.latest}.json`), when = new Date(lock.locked).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
  const hope = { beat: 'Does it beat the S&amp;P 500?', trail: 'Does it trail the S&amp;P 500?', 'fall less': 'Does it fall less than before?', match: 'Followed only', income: 'Followed only' }
  const list = lock.baskets.map(b => `<tr data-basket="${b.id}"><th scope="row">${b.prompt}. ${esc(b.name)}<small>${b.stocks.map(([t]) => t).join(', ')}</small></th><td>${hope[b.expect] ?? 'Compared with the one above'}</td><td data-score>not yet</td></tr>`).join('')
  return `<p>So we asked Claude all nine prompts in fresh chats and locked every answer on ${when} UTC. Each is bought at the next closing price and then left alone.</p>
<p class="big" id="live">Nothing has been scored yet.</p>
${locks.same.map(x => `<p>${esc(x.text)}</p>`).join('')}
${chain(`All ${lock.baskets.length} locked baskets`, false, `<div class="scroll"><table class="locks"><thead><tr><th scope="col">Basket</th><th scope="col">What we check</th><th scope="col">So far</th></tr></thead><tbody>${list}</tbody></table></div><p>The full answers are <a href="${REPO}/tree/main/picks">in the repository</a>.</p>`)}
${chain('Lock an answer of your own', false, `<p>Ask any AI for stocks, then lock them on your own computer. It needs Node.js 22, no key and no account.</p><pre><code>npx -y github:naimkatiman/prompt-vs-market lock NVDA KO</code></pre><p>Run the same line with <code>score</code> later to see if they beat the S&amp;P 500.</p>`)}`
}

mkdirSync('dist/data', { recursive: true })
for (const f of ['style.css', 'app.js', 'scene.js', 'shared.js', 'three.js', 'fonts', 'icon.svg', 'og.jpg']) if (existsSync(`site/${f}`)) cpSync(`site/${f}`, `dist/${f}`, { recursive: true })
writeFileSync('dist/index.html', html)
writeFileSync('dist/data/results.json', JSON.stringify(r))
writeFileSync('dist/data/prompts.json', JSON.stringify({ prompts: prompts.map(({ id, short, kind }) => ({ id, short, kind })) }))
if (live) cpSync('data/live.json', 'dist/data/live.json')
if (locks) cpSync('picks/index.json', 'dist/data/locks.json')
console.log(`dist/ written with ${real ? 'real' : 'MADE-UP'} results`)
