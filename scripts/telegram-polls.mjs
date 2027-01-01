// After `vite build`: write dist/telegram-polls/<mock id>.json — the ready-made Telegram messages for each
// daily mock (opening message, 10 quiz polls, closing message). The daily_mock_polls Cloud Function posts
// that day's file to the channel. To change the wording, edit EVENING/MORNING here and push. (2026-12-30)
// Also dist/telegram-polls/REVISION-<date>.json: an older mock again as morning revision, posted by
// daily_mock_revision. The 13 Nov 2026 mock goes out on 30 Dec 2026, the 14 Nov one on 31 Dec 2026, and so on.
// And dist/telegram-polls/PAPER-<paper id>.json: one real PSC English paper a day at 2 PM, posted by
// daily_english_paper in the order of PAPERS.json (oldest exam first). Papers whose answer key is not final
// are left out; once a key is final in papers.json, that paper joins the list by its exam date. (2026-12-31)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const read = f => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'))
const papers = read('modelPapers.json')
const questions = read('modelQuestions.json')
const SITE = 'https://howcome.in'
const REVISION_FROM = '2026-11-13', REVISION_AFTER_DAYS = 47
const Q_MAX = 300, OPT_MAX = 100, EXP_MAX = 200, DESC_MAX = 1024   // Telegram's limits

// The channel's messages, one pair per weekday (Sunday first): [opening, closing]. {link} = that mock in the app.
const EVENING = [
  ['Sunday ഒക്കെ enjoy ചെയ്തോ? കിടക്കുന്നതിന് മുമ്പ് ഒരു ചെറിയ mock ആവാം.',
    'ഈ ആഴ്ച അങ്ങനെ കഴിഞ്ഞു. ഇന്ന് എത്ര കിട്ടി? തെറ്റിയത് നോക്കിയിട്ട് കിടന്നാൽ നാളെ ഓർമ്മയുണ്ടാവും: {link}'],
  ['Monday ആയതിന്റെ ക്ഷീണം ഉണ്ടാവും, അറിയാം. എന്നാലും ഒരു 10 ചോദ്യം നോക്കിയിട്ട് പോയാലോ?',
    'കഴിഞ്ഞു! ആഴ്ചയിലെ ആദ്യത്തെ മാർക്ക് എത്രയാ? Comment ചെയ്യൂ. തെറ്റിയതിന്റെ detailed explanation app-ൽ ഉണ്ട്: {link}'],
  ['എല്ലാരും എത്തിയോ? ഇന്നത്തെ 10 ചോദ്യം ഇതാ. സമയമെടുത്ത് വായിച്ചിട്ട് ഉത്തരം കൊടുത്താൽ മതി.',
    'എങ്ങനെ ഉണ്ടായിരുന്നു, എളുപ്പമായിരുന്നോ? മാർക്ക് താഴെ പറയൂ. സംശയമുള്ള ചോദ്യങ്ങളുടെ explanation ഇവിടെ നോക്കാം: {link}'],
  ['പഠിക്കാൻ മടിയുള്ള ദിവസമാണോ? എങ്കിൽ ഇത് മാത്രം ചെയ്തോ. 10 ചോദ്യം, അത്രേ ഉള്ളൂ.',
    'മടി മാറിയോ? 😄 എത്ര കിട്ടിയെന്ന് comment ചെയ്യണേ. Detailed explanation വേണ്ടവർക്ക് ഈ mock app-ൽ ഉണ്ട്: {link}'],
  ['ഇന്ന് ആരാ 10-ൽ 10 വാങ്ങാൻ പോകുന്നേ? നോക്കാം, തുടങ്ങിക്കോ.',
    '10-ൽ 10 കിട്ടിയവർ ഉണ്ടോ? കൈ പൊക്കിക്കേ 🙋 ബാക്കിയുള്ളവരും മാർക്ക് പറയൂ. എവിടെയാ തെറ്റിയതെന്ന് ഇവിടെ നോക്കാം: {link}'],
  ['Weekend mood ആയോ? അതിന് മുമ്പ് ഇത് കൂടി തീർത്തേക്കാം. 10 മിനിറ്റ് മതി.',
    'ഇനി ധൈര്യമായി weekend തുടങ്ങാം. പോകുന്നതിന് മുമ്പ് മാർക്ക് ഒന്ന് comment ചെയ്തേക്കണേ. Explanation app-ൽ ഉണ്ട്: {link}'],
  ['ശനിയാഴ്ച വൈകുന്നേരം പഠിക്കാൻ ഇരിക്കുന്നവർക്ക് ഒരു സല്യൂട്ട്. ഇതാ ഇന്നത്തെ mock.',
    'ഇന്ന് കുഴപ്പിച്ച ചോദ്യം ഏതാ? മാർക്കിന്റെ കൂടെ അതും comment ചെയ്യൂ. അതിന്റെ explanation ഇവിടെ കിട്ടും: {link}'],
]
const MORNING = [
  ['Sunday ആയിട്ട് നേരത്തെ എണീറ്റോ? 😄 എന്തായാലും വന്നതല്ലേ, ഒരു revision ചെയ്തിട്ട് പോകാം.',
    'Sunday-യും പഠിച്ചവർ മാർക്ക് പറഞ്ഞിട്ട് പോയാൽ മതി. Explanation ഇവിടെ: {link} വൈകിട്ട് 7-ന് അടുത്തത്.'],
  ['Good morning. പുതിയത് പഠിക്കുന്നതിന് മുമ്പ് പഴയത് ഓർമ്മയുണ്ടോ എന്ന് നോക്കാം.',
    'എത്ര ഓർമ്മയുണ്ടായിരുന്നു? മാർക്ക് പറയൂ. മറന്നുപോയത് ഇവിടെ നോക്കാം: {link} വൈകിട്ട് 7-ന് പുതിയ mock ഉണ്ട്.'],
  ['ചായ കുടിച്ചോ? എങ്കിൽ ഈ പഴയ mock ഒന്നുകൂടി ചെയ്ത് നോക്കാം.',
    'ആദ്യം ചെയ്തതിനേക്കാൾ മാർക്ക് കൂടിയോ? Comment ചെയ്യൂ. Detailed explanation: {link} ബാക്കി വൈകിട്ട് 7-ന്.'],
  ['ഈ mock അന്ന് miss ആയവർ ഉണ്ടോ? ഇതാ ഒരു chance കൂടി. ചെയ്തവർക്ക് revision.',
    'ആദ്യമായിട്ട് ചെയ്തവരും വീണ്ടും ചെയ്തവരും മാർക്ക് പറയണേ. Explanation app-ൽ ഉണ്ട്: {link} വൈകിട്ട് കാണാം.'],
  ['പഠിച്ചതൊക്കെ മറക്കും, അത് normal ആണ്. അതിനാണല്ലോ revision. തുടങ്ങാം?',
    'പണ്ട് തെറ്റിയത് ഇന്ന് ശരിയായോ? അതാണ് കാര്യം. മാർക്ക് comment ചെയ്യൂ. Explanation ഇവിടെ: {link} പുതിയത് 7 മണിക്ക്.'],
  ['Bus-ലോ break-ലോ ആണോ? Phone കയ്യിലുണ്ടല്ലോ, ഈ 10 എണ്ണം നോക്കിക്കോ.',
    'എത്ര ശരിയായി? താഴെ പറഞ്ഞേക്കൂ. സമയം കിട്ടുമ്പോൾ explanation കൂടി വായിക്കണേ: {link} വൈകിട്ട് 7-ന് വീണ്ടും വരാം.'],
  ['ഇന്ന് കുറച്ച് സമയം ഉണ്ടാവുമല്ലോ. തിരക്കില്ലാതെ ഈ പഴയ mock ഒന്ന് ചെയ്ത് നോക്കൂ.',
    'മാർക്ക് പറയൂ, കുറഞ്ഞാലും കുഴപ്പമില്ല. ഇന്ന് explanation മുഴുവനായി വായിക്കാൻ പറ്റിയ ദിവസമാണ്: {link} പുതിയ mock 7 മണിക്ക്.'],
]

// The 2 PM paper: these take turns, one pair per paper, so no weekday or date in the wording.
const PAPER = [
  ['ഊണ് കഴിഞ്ഞോ? ഉറക്കം വരുന്നതിന് മുമ്പ് PSC ശരിക്കും ചോദിച്ച ഒരു English paper നോക്കാം.',
    'ഈ paper-ൽ എത്ര ശരിയായി? മാർക്ക് comment ചെയ്യൂ. മുഴുവൻ explanation app-ൽ ഉണ്ട്: {link}'],
  ['ഇത് mock അല്ല, PSC പരീക്ഷയ്ക്ക് വന്ന ചോദ്യങ്ങളാണ്. Exam hall-ൽ ആണെന്ന് വിചാരിച്ച് ചെയ്തോ.',
    'Exam hall-ൽ ആയിരുന്നെങ്കിൽ എത്ര കിട്ടിയേനെ? താഴെ പറയൂ. Detailed explanation ഇവിടെ: {link}'],
  ['ഈ പരീക്ഷ എഴുതിയവർ ആരെങ്കിലും ഇവിടെ ഉണ്ടോ? ഇല്ലെങ്കിലും സാരമില്ല, ഇപ്പോൾ എഴുതാം.',
    'എങ്ങനെ ഉണ്ടായിരുന്നു paper? മാർക്ക് പറയണേ. തെറ്റിയതിന്റെ explanation ഇവിടെ നോക്കാം: {link}'],
  ['PSC ചോദ്യങ്ങൾ ആവർത്തിക്കും എന്ന് അറിയാമല്ലോ. അതുകൊണ്ട് ഈ paper വെറുതെ വിടണ്ട.',
    'ഇതിൽ മുമ്പ് കണ്ട ചോദ്യങ്ങൾ ഉണ്ടായിരുന്നോ? മാർക്കിന്റെ കൂടെ അതും പറയൂ. Explanation app-ൽ: {link}'],
  ['കുറച്ച് സമയം കിട്ടിയോ? എങ്കിൽ ഒരു previous question paper തീർത്തേക്കാം.',
    'തീർന്നു! എത്ര കിട്ടി? കുറഞ്ഞാലും കുഴപ്പമില്ല, explanation വായിച്ചാൽ മതി: {link}'],
]

// The day's opening (with one line on the mock) and closing (link on its own line).
function wording(set, day, p, qs) {
  const topics = [...new Set(qs.map(q => q.topic).filter(Boolean))]
  const [open, close] = set[day.getUTCDay()]
  return [
    `${open}\n\nMock #${p.mockNumber} · ${topics.slice(0, 2).join(', ')}${topics.length > 2 ? ' & more' : ''}`,
    close.replace(/ \{link\} ?/, `\n${SITE}/mock?paper=${p.id}\n`).trim(),
  ]
}

const cut = (s, n) => {
  if (s.length <= n) return s
  s = s.slice(0, n - 1).replace(/[\uD800-\uDBFF]$/, '')
  if (s.slice(-40).includes(' ')) s = s.slice(0, s.lastIndexOf(' '))
  return s.replace(/[\s,;:—(-]+$/, '') + '…'
}

// Polls can't show italics or underlines, so __word__ becomes “word” and the instruction says "in quotes".
const MARKED = /(?<!_)__(?!_)([^_]+)__(?!_)/g
function plain(text, reword = text.search(MARKED) >= 0) {
  text = text.replace(MARKED, (_, w) => `“${w.trim()}”`)
  if (reword) {
    text = text.replace(/\bin italics\b/gi, 'in quotes')
      .replace(/\bthe underlined as answer\b/gi, 'the quoted part as answer')
      .replace(/\bunderlined\b/gi, 'quoted')
  }
  return text.replace(/_{4,}/g, '_____').replace(/[ \t]+/g, ' ').trim()
}

function explain(q) {
  const right = plain(q[`option${q.correctAnswer}`])
  const head = cut(`✅ (${q.correctAnswer}) ${right}`, 80)
  const body = (q.explanation?.correct || '').split('\n').map(l => l.replace(/^[\s•]+/, '').trim())
    .find(l => l && !l.startsWith('✅'))
  return body ? `${head}\n${cut(plain(body), EXP_MAX - head.length - 1)}` : head
}

// realPaper: PSC itself has printed the same option twice, so vote by letter there. In a mock that is a mistake.
function poll(q, n, total, realPaper = false) {
  const letters = ['A', 'B', 'C', 'D']
  const options = letters.map(l => plain(q[`option${l}`]))
  // The marked words may be only in the options, so look at the whole question before rewording it.
  const marked = [q.questionText, ...letters.map(l => q[`option${l}`])].some(t => t.search(MARKED) >= 0)
  const out = {
    question: `Q${n}/${total}. ${plain(q.questionText, marked)}`,
    options, correct: letters.indexOf(q.correctAnswer), explanation: explain(q),
  }
  // An option over Telegram's 100 characters: list all four above the poll and vote by letter.
  if (options.some(o => o.length > OPT_MAX) || (realPaper && new Set(options).size < 4)) {
    out.description = options.map((o, i) => `${letters[i]}) ${o}`).join('\n\n')
    out.options = letters
  }
  const bad = out.question.length > Q_MAX || out.correct < 0 || out.options.some(o => !o)
    || new Set(out.options).size < 4 || out.explanation.length > EXP_MAX || (out.description || '').length > DESC_MAX
  if (bad) throw new Error(`Telegram poll won't fit: ${q.id}`)
  return out
}

const MEDIUM = { M: 'Malayalam', E: 'English', T: 'Tamil', K: 'Kannada', TM: 'Tamil & Malayalam', KM: 'Kannada & Malayalam', KE: 'Kannada & English' }
const longDate = d => new Date(`${d} UTC`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

// Category numbers: papers.json does not have them all, so the same question paper (same code and exam date) in the
// Full 100 and Malayalam lists fills the gaps. A list ending in a comma was cut short by PSC, so it gets "etc.".
const sitting = p => {
  const m = p.paperCode.match(/^0*(\d+)\/(\d+)/)
  return m && [m[1], m[2].slice(-2), p.paperCode.includes('OL'), p.date].join('|')
}
const codes = s => (s || '').split(',').map(c => c.trim()).filter(Boolean)
const otherLists = [...read('fullPapers.json'), ...read('mlPapers.json')]
function categoryNumbers(p) {
  const same = otherLists.filter(o => o.categoryCode && sitting(o) === sitting(p)).map(o => o.categoryCode)
  const own = codes(p.categoryCode)
  const fuller = same.filter(s => own.every(c => codes(s).includes(c))).sort((a, b) => codes(b).length - codes(a).length)[0]
  const list = codes(fuller).length > own.length ? codes(fuller) : own
  const cutShort = [p.categoryCode, ...same].some(s => /,\s*$/.test(s || '') && codes(s).length >= list.length)
  return list.length ? list.join(', ') + (cutShort ? ' etc.' : '') : ''
}

// Everything we know about the exam, at the top of the first message.
function examDetails(p, posted, total) {
  const cat = categoryNumbers(p)
  return [
    `📄 PSC Question Paper ${p.paperCode}`, '',
    `📝 Exam: ${p.post}`,
    p.dept && !p.post.toLowerCase().includes(p.dept.toLowerCase()) && `🏢 Department: ${p.dept}`,
    `📅 Exam date: ${longDate(p.date)}`,
    cat ? `🔢 Category No: ${cat}` : null,
    MEDIUM[p.medium] && `🗣 Medium: ${MEDIUM[p.medium]}`,
    '🔑 Answers: PSC Final Answer Key',
    `❓ English questions: ${posted}${posted < total ? ` (of ${total}; the long ones are in the app)` : ''}`,
  ].filter(l => l || l === '').join('\n')
}

const dir = new URL('../dist/telegram-polls/', import.meta.url)
mkdirSync(dir, { recursive: true })
let n = 0, revisions = 0
for (const p of papers) {
  if (p.type !== 'daily' || p.status === 'draft' || !p.publishedAt || p.publishedAt.slice(0, 10) < REVISION_FROM) continue
  const qs = questions.filter(q => q.paperId === p.id)
    .sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0)).slice(0, p.questionCount || undefined)
  if (!qs.length) continue
  const polls = qs.map((q, i) => poll(q, i + 1, qs.length))
  const save = (name, [open, close]) => writeFileSync(new URL(`${name}.json`, dir),
    JSON.stringify({ id: p.id, mockNumber: p.mockNumber, opening: open, polls, closing: close }))

  const day = new Date(`${p.publishedAt.slice(0, 10)}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + REVISION_AFTER_DAYS)
  save(`REVISION-${day.toISOString().slice(0, 10)}`, wording(MORNING, day, p, qs))
  revisions++
  if (p.publishedAt.slice(0, 10) < '2026-12-30') continue   // the evening polls began on this date
  save(p.id, wording(EVENING, new Date(`${p.publishedAt.slice(0, 10)}T00:00:00Z`), p, qs))
  n++
}

const pscQuestions = new Map()
for (const q of read('questions.json')) pscQuestions.set(q.paperId, [...(pscQuestions.get(q.paperId) || []), q])
const order = []
const finals = read('papers.json').filter(p => p.answerKeyStatus === 'final' && pscQuestions.has(p.id))
  .sort((a, b) => new Date(a.date) - new Date(b.date))
for (const p of finals) {
  const all = pscQuestions.get(p.id).sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0))
  // Questions too long for a poll (mostly passages) are left out: the owner's choice.
  const qs = all.filter(q => plain(q.questionText).length <= Q_MAX - 'Q99/99. '.length)
  if (!qs.length) continue
  let polls
  try { polls = qs.map((q, i) => poll(q, i + 1, qs.length, true)) } catch (e) {   // never stop the website's build for this
    console.warn(`telegram-polls: ${p.id} left out - ${e.message}`)
    continue
  }
  const [open, close] = PAPER[order.length % PAPER.length]
  writeFileSync(new URL(`PAPER-${p.id}.json`, dir), JSON.stringify({
    id: p.id,
    opening: `${examDetails(p, qs.length, all.length)}\n\n${open}`,
    polls,
    closing: close.replace(/ \{link\}/, `\n${SITE}/papers/${p.id}`),
  }))
  order.push(p.id)
}
writeFileSync(new URL('PAPERS.json', dir), JSON.stringify(order))
console.log(`telegram-polls: ${n} daily mocks, ${revisions} revisions, ${order.length} English papers`)
