// After `vite build`: write dist/telegram-polls/<mock id>.json — the ready-made Telegram messages for each
// daily mock (opening message, 10 quiz polls, closing message). The daily_mock_polls Cloud Function posts
// that day's file to the channel. To change the wording, edit opening()/closing() here and push. (2026-12-30)
// Also dist/telegram-polls/REVISION-<date>.json: an older mock again as morning revision, posted by
// daily_mock_revision. The 13 Nov 2026 mock goes out on 30 Dec 2026, the 14 Nov one on 31 Dec 2026, and so on.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const read = f => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'))
const papers = read('modelPapers.json')
const questions = read('modelQuestions.json')
const SITE = 'https://howcome.in'
const REVISION_FROM = '2026-11-13', REVISION_AFTER_DAYS = 47
const Q_MAX = 300, OPT_MAX = 100, EXP_MAX = 200, DESC_MAX = 1024   // Telegram's limits

// One opening line per weekday (Sunday first), so the channel doesn't read the same every day.
const HELLO = [
  'Sunday ആണെന്ന് കരുതി mock test-ന് അവധിയില്ല കേട്ടോ! 😄',
  'പുതിയ ആഴ്ച, പുതിയ തുടക്കം! ഇന്നത്തെ mock test റെഡി 🔥',
  'ഇന്നത്തെ mock test എത്തി! നിങ്ങൾ റെഡി ആണോ? 😎',
  'ആഴ്ച പകുതിയായി, പഠനം പകുതിയാക്കല്ലേ! ഇന്നത്തെ mock test ഇതാ 💪',
  'ഒരു 10 മിനിറ്റ് ഉണ്ടോ? ഇന്നത്തെ mock test ഒന്ന് നോക്കിയാലോ? 😉',
  'Weekend തുടങ്ങും മുമ്പ് ഒരു mock test ആയാലോ? 🔥',
  'ശനിയാഴ്ച സ്പെഷ്യൽ! ഇന്നത്തെ mock test റെഡി, നിങ്ങളോ? 😎',
]

function opening(p, qs) {
  const day = new Date(`${p.publishedAt.slice(0, 10)}T00:00:00Z`)
  const date = day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const topics = [...new Set(qs.map(q => q.topic).filter(Boolean))]
  return `${HELLO[day.getUTCDay()]}

📝 HOW COME? Free Mock Test #${p.mockNumber}
📅 ${date}
📚 ${topics.slice(0, 3).join(', ')}${topics.length > 3 ? ' & more' : ''}
❓ ${qs.length} questions • ${qs.length} marks • negative mark ഇല്ല

ഓരോ poll-ലും ശരിയെന്ന് തോന്നുന്ന ഉത്തരം tap ചെയ്യൂ. തെറ്റിയാൽ പേടിക്കേണ്ട, 💡 tap ചെയ്താൽ explanation കാണാം.

മാർക്ക് എണ്ണി വെക്കാൻ മറക്കല്ലേ, അവസാനം ചോദിക്കും! 😄
Ready? എങ്കിൽ തുടങ്ങാം 👇`
}

function closing(p, qs) {
  return `🏁 ഇന്നത്തെ mock test കഴിഞ്ഞു!

${qs.length}-ൽ നിങ്ങൾക്ക് എത്ര കിട്ടി? 🤔
നിങ്ങളുടെ മാർക്ക് താഴെ comment ചെയ്യൂ 👇

🏆 9-10: പൊളിച്ചു! ഇതേ ഫോം തുടരൂ
💪 6-8: സൂപ്പർ! ഒന്നുകൂടി revise ചെയ്താൽ full mark
📖 0-5: വിഷമിക്കേണ്ട. ഇന്ന് തെറ്റിയത് പരീക്ഷയ്ക്ക് തെറ്റില്ല!

📲 ഓരോ ചോദ്യത്തിന്റെയും detailed explanation വേണോ? ഈ mock test (#${p.mockNumber}) HOW COME? app-ൽ നോക്കൂ, free ആണ്:
${SITE}/mock?paper=${p.id}

നാളെ അടുത്ത mock test-ൽ കാണാം ❤️
Every failure is a lesson.`
}

// Revision openings, one per weekday (Sunday first).
const HELLO_REVISION = [
  'Good morning! ☀️ Sunday രാവിലെ ഒരു ചെറിയ revision ആയാലോ? 😄',
  'Good morning! ☀️ പുതിയ ആഴ്ച revision-ൽ തുടങ്ങാം 🔥',
  'Good morning! ☀️ പഴയ mock test ഓർമ്മയുണ്ടോ? ഒന്ന് നോക്കാം 😎',
  'Good morning! ☀️ പഠിച്ചത് മറന്നോ എന്ന് ഒന്ന് നോക്കിയാലോ? 😉',
  'Good morning! ☀️ ചായ കുടിച്ചോ? എങ്കിൽ ഒരു revision ആവാം ☕',
  'Good morning! ☀️ ഇന്നത്തെ revision റെഡി, നിങ്ങളോ? 💪',
  'Good morning! ☀️ ശനിയാഴ്ച revision മുടക്കല്ലേ! 🔥',
]

const longDate = day => day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

function revisionOpening(p, qs, day) {
  const topics = [...new Set(qs.map(q => q.topic).filter(Boolean))]
  return `${HELLO_REVISION[day.getUTCDay()]}

🔁 HOW COME? Mock Test Revision: Mock #${p.mockNumber}
📅 ആദ്യം വന്നത്: ${longDate(new Date(`${p.publishedAt.slice(0, 10)}T00:00:00Z`))}
📚 ${topics.slice(0, 3).join(', ')}${topics.length > 3 ? ' & more' : ''}
❓ ${qs.length} questions • ${qs.length} marks • negative mark ഇല്ല

നേരത്തെ എഴുതിയവർക്ക് ഇത് revision, എഴുതാത്തവർക്ക് ഇത് പുതിയ mock test!
തെറ്റിയാൽ 💡 tap ചെയ്താൽ explanation കാണാം.

മാർക്ക് എണ്ണി വെക്കണേ 😄
Ready? എങ്കിൽ തുടങ്ങാം 👇`
}

function revisionClosing(p, qs) {
  return `🏁 ഇന്നത്തെ revision കഴിഞ്ഞു!

${qs.length}-ൽ എത്ര കിട്ടി? 🤔 നിങ്ങളുടെ മാർക്ക് താഴെ comment ചെയ്യൂ 👇
നേരത്തെ ഈ mock test എഴുതിയവർ, ഇത്തവണ മാർക്ക് കൂടിയോ എന്ന് കൂടി പറയണേ! 😄

📲 ഓരോ ചോദ്യത്തിന്റെയും detailed explanation വേണോ? ഈ mock test (#${p.mockNumber}) HOW COME? app-ൽ നോക്കൂ, free ആണ്:
${SITE}/mock?paper=${p.id}

ഇന്ന് വൈകിട്ട് 7 മണിക്ക് പുതിയ mock test-ൽ കാണാം ❤️
Every failure is a lesson.`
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

function poll(q, n, total) {
  const letters = ['A', 'B', 'C', 'D']
  const options = letters.map(l => plain(q[`option${l}`]))
  // The marked words may be only in the options, so look at the whole question before rewording it.
  const marked = [q.questionText, ...letters.map(l => q[`option${l}`])].some(t => t.search(MARKED) >= 0)
  const out = {
    question: `Q${n}/${total}. ${plain(q.questionText, marked)}`,
    options, correct: letters.indexOf(q.correctAnswer), explanation: explain(q),
  }
  // An option over Telegram's 100 characters: list all four above the poll and vote by letter.
  if (options.some(o => o.length > OPT_MAX)) {
    out.description = options.map((o, i) => `${letters[i]}) ${o}`).join('\n\n')
    out.options = letters
  }
  const bad = out.question.length > Q_MAX || out.correct < 0 || out.options.some(o => !o)
    || new Set(out.options).size < 4 || out.explanation.length > EXP_MAX || (out.description || '').length > DESC_MAX
  if (bad) throw new Error(`Telegram poll won't fit: ${q.id}`)
  return out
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
  const save = (name, open, close) => writeFileSync(new URL(`${name}.json`, dir),
    JSON.stringify({ id: p.id, mockNumber: p.mockNumber, opening: open, polls, closing: close }))

  const day = new Date(`${p.publishedAt.slice(0, 10)}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + REVISION_AFTER_DAYS)
  save(`REVISION-${day.toISOString().slice(0, 10)}`, revisionOpening(p, qs, day), revisionClosing(p, qs))
  revisions++
  if (p.publishedAt.slice(0, 10) < '2026-12-30') continue   // the evening polls began on this date
  save(p.id, opening(p, qs), closing(p, qs))
  n++
}
console.log(`telegram-polls: ${n} daily mocks, ${revisions} revisions`)
