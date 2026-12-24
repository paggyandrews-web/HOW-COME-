import { useState, useEffect, useMemo } from 'react'
import { useSearchParams, useLocation, useNavigate, Link } from 'react-router-dom'
import SignupGate from '../components/SignupGate'
import questions from '../data/questions.json'
import papers from '../data/papers.json'
import modelQuestions from '../data/modelQuestions.json'
import OmrBubble, { bubbleState } from '../components/OmrBubble'
import Confetti from '../components/Confetti'
import QuestionImages, { optionRows } from '../components/QuestionImages'
import Dropdown from '../components/Dropdown'
import { useResults } from '../hooks/useResults'
import { useAuth } from '../contexts/AuthContext'
import { useBookmarks } from '../hooks/useBookmarks'
import { useExtraQuestions, loadExtraQuestions } from '../utils/extraQuestions'
import ReportQuestionButton from '../components/ReportQuestionButton'
import { useStreak, isStreakMilestone } from '../hooks/useStreak'
import { unlockAudio, playChime } from '../utils/sound'
import { tap } from '../utils/haptics'
import { paperInfo } from '../utils/paperInfo'

/* "025/2024 M · 17-Feb-2024 · Q30 · Women Civil Excise Officer" — same line
 * the PDF books print above each question. Nothing for mock-test questions. */
function PaperSource({ q, className = '' }) {
  const info = paperInfo(q.paperId)
  if (!info) return null
  const parts = [info.date, q.questionNumber ? `Q${q.questionNumber}` : '', info.post].filter(Boolean)
  return (
    <div className={`text-xs leading-snug ${className}`} style={{ color: 'var(--text2)' }}>
      <span className="font-semibold" style={{ color: 'var(--text)' }}>{info.code}</span>
      {parts.map((t, i) => <span key={i}> · {t}</span>)}
    </div>
  )
}

/* Optional per-question note (q.note) shown with the question, before it is
 * answered — e.g. "statements are as of the exam date" on dated questions. */
function QuestionNote({ q, className = '' }) {
  if (!q.note) return null
  return (
    <div className={`text-xs leading-relaxed rounded-lg px-3 py-2 ${className}`}
      style={{ background: 'var(--bg2)', color: 'var(--text2)', borderLeft: '3px solid #f59e0b' }}>
      {q.note}
    </div>
  )
}

// Bookmarks and past-mistake ids can point at a regular PSC paper question
// or a mock-test (model paper) question — same as the /quiz?questionId=
// deep link, the 'Saved' and 'Mistakes' pools below search both banks.
const ALL_QUESTIONS = [...questions, ...modelQuestions]
const BASE_IDS = new Set(ALL_QUESTIONS.map(q => q.id))
// Bookmarks from the Malayalam and subject (Full 100) sections live in other
// banks, loaded on demand (utils/extraQuestions.js).

function formatQuestion(text) {
  if (!text) return text
  const breaks = [
    'In the above sentence', 'In the above passage', 'In the above paragraph',
    'Choose the correct', 'Choose the appropriate', 'Choose the best',
    'Choose the most appropriate', 'Choose your answer from',
    'Find the error', 'Find the odd', 'Find out the', 'Identify the',
    'Select the correct', 'Select the appropriate', 'Which of the following',
    'Fill in the blank', 'Pick out the', 'Point out the',
    'Change the sentence', 'Change into', 'Correct the sentence',
  ]
  let result = text
  breaks.forEach(phrase => {
    result = result.replace(new RegExp(`\\.\\s+(${phrase})`, 'gi'), '.\n\n$1')
  })
  // NOTE: previously also split on " : " followed by a capital letter, to
  // separate an instruction from its content (e.g. "Change the voice :
  // Cats catch mice."). Removed — it false-triggered on word-pair analogy
  // questions like "Duke : Duchess, Bachelor : ____" or "Bitter :
  // Bitterness, Reject : ____", breaking them onto a stray line. Instruction
  // + content splits are handled by an explicit \n in questionText instead.
  // Split at ? when followed by the actual sentence to complete (e.g. "Rewrite into...")
  result = result.replace(/\?\s+([A-Z])/g, '?\n\n$1')
  // Split at ?" or ?' when followed by an instruction (e.g. ?" Rewrite into indirect speech.)
  result = result.replace(/\?(["'])\s+([A-Z])/g, '?$1\n\n$2')
  return result
}

function renderWithUnderlines(text) {
  const parts = text.split(/((?<![_])__[^_]+__(?![_])|~~[^~]+~~)/)
  return parts.map((part, i) => {
    if (part.startsWith('__') && part.endsWith('__') && !part.slice(2, -2).includes('_')) {
      const word = part.slice(2, -2)
      return (
        <span key={i} style={{
          textDecoration: 'underline',
          textDecorationThickness: '2px',
          backgroundColor: 'rgba(250, 204, 21, 0.25)',
          fontWeight: 'bold'
        }}>{word}</span>
      )
    }
    if (part.startsWith('~~') && part.endsWith('~~') && !part.slice(2, -2).includes('~')) {
      const word = part.slice(2, -2)
      return (
        <span key={i} style={{ color: '#dc2626', fontSize: '0.75em' }}>{word}</span>
      )
    }
    return <span key={i}>{part}</span>
  })
}

// "a | b" lines (match-the-following, small tables) grouped into one table
function QuestionTable({ rows }) {
  return (
    <table className="my-2" style={{ borderCollapse: 'collapse', fontSize: 14 }}>
      <tbody>
        {rows.map((cells, r) => (
          <tr key={r}>
            {cells.map((c, i) => (
              <td key={i} style={{ border: '1px solid var(--border)', padding: '4px 10px', verticalAlign: 'top' }}>{renderWithUnderlines(c)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const isTableLine = line => / \| |^\|.*\|$/.test(line.trim())
const isRuleLine = line => /^\|?[\s:|-]*-{2,}[\s:|-]*$/.test(line)

function groupLines(lines) {
  const out = []
  lines.forEach(line => {
    const table = isTableLine(line)
    const last = out[out.length - 1]
    if (!table) { out.push(line); return }
    if (isRuleLine(line)) return
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
    if (Array.isArray(last)) last.push(cells)
    else out.push([cells])
  })
  return out
}

// Fix 1: Question number left-aligned
function QuestionText({ num, text }) {
  if (!text) return null
  const formatted = formatQuestion(text)
  const lines = groupLines(formatted.split('\n'))
  return (
    <div className="flex gap-2" style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: '15px' }}>
      {num && (
        <span className="font-bold shrink-0 self-start">{num}.</span>
      )}
      <div className="font-medium leading-relaxed">
        {lines.map((line, i) => (
          Array.isArray(line) ? <QuestionTable key={i} rows={line} /> : (
            <span key={i}>
              {i > 0 && !Array.isArray(lines[i - 1]) && <br />}
              {renderWithUnderlines(line)}
            </span>
          )
        ))}
      </div>
    </div>
  )
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Score ring that fills up while the percentage counts from 0
function ScoreRing({ pct }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? pct : 0))
  useEffect(() => {
    if (reducedMotion()) { setShown(pct); return }
    let raf, start
    const step = t => {
      start ??= t
      const k = Math.min((t - start) / 900, 1)
      setShown(Math.round(pct * (1 - (1 - k) ** 3)))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    // a hidden tab pauses animation frames: never leave a wrong number standing
    const done = setTimeout(() => setShown(pct), 1200)
    return () => { cancelAnimationFrame(raf); clearTimeout(done) }
  }, [pct])
  const R = 52, C = 2 * Math.PI * R
  const color = pct >= 71 ? 'var(--ok)' : pct >= 51 ? 'var(--accent)' : pct >= 31 ? '#f59e0b' : 'var(--bad)'
  return (
    <div className="mx-auto mb-3" style={{ position: 'relative', width: 124, height: 124 }} role="img" aria-label={`${pct}% correct`}>
      <svg width="124" height="124" viewBox="0 0 124 124" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx="62" cy="62" r={R} fill="none" stroke="var(--bg2)" strokeWidth="9" />
        {shown > 0 && <circle cx="62" cy="62" r={R} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - shown / 100)} />}
      </svg>
      <div className="text-3xl font-bold" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}>
        {shown}%
      </div>
    </div>
  )
}

// Correct answers in a row, counting back from question i
function runLength(questions, answers, i) {
  let n = 0
  while (i - n >= 0 && answers[i - n] && answers[i - n] === questions[i - n].correctAnswer) n++
  return n
}

function ExplanationText({ text }) {
  if (!text) return null
  return (
    <div className="text-sm leading-relaxed">
      {text.split('\n').map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} className="h-2" />
        const isHeader = /^[✅📌❌💡]/.test(trimmed)
        const isBullet = trimmed.startsWith('•')
        const isNumbered = /^\d+\./.test(trimmed)
        const needsBullet = !isHeader && !isBullet && !isNumbered
        return (
          <div key={i} className="mb-1" style={{ display: 'flex', gap: '6px' }}>
            {needsBullet && <span style={{ flexShrink: 0, color: 'var(--accent)' }}>•</span>}
            <span>{line}</span>
          </div>
        )
      })}
    </div>
  )
}

function ExplanationBlock({ explanation }) {
  if (!explanation) return null
  if (typeof explanation !== 'object') {
    return (
      <div className="p-4" style={{ background: 'var(--bg2)', color: 'var(--text)' }}>
        💡 {explanation}
      </div>
    )
  }
  return (
    <>
      {explanation.correct && (
        <div className="p-4" style={{ background: 'var(--bg2)', color: 'var(--text)' }}>
          <ExplanationText text={explanation.correct} />
        </div>
      )}
      {explanation.rule && (
        <div className="p-4 border-t" style={{ background: 'var(--bg2)', color: 'var(--text)', borderColor: 'var(--border)' }}>
          <ExplanationText text={explanation.rule} />
        </div>
      )}
      {explanation.wrong && (
        <div className="p-4 border-t" style={{ background: 'var(--bg2)', color: 'var(--text)', borderColor: 'var(--border)' }}>
          <ExplanationText text={explanation.wrong} />
        </div>
      )}
      {explanation.tip && (
        <div className="p-4 border-t" style={{ background: 'var(--bg2)', color: 'var(--text)', borderColor: 'var(--border)' }}>
          <ExplanationText text={explanation.tip} />
        </div>
      )}
    </>
  )
}

/* ── Share Result ─────────────────────────────────── */

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.arcTo(x + w, y, x + w, y + r, r)
  ctx.lineTo(x + w, y + h - r)
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r)
  ctx.lineTo(x + r, y + h)
  ctx.arcTo(x, y + h, x, y + h - r, r)
  ctx.lineTo(x, y + r)
  ctx.arcTo(x, y, x + r, y, r)
  ctx.closePath()
}

function generateShareCanvas({ score, total, pct, icon, topicStats }) {
  const W = 800, H = 800
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  // Background
  ctx.fillStyle = '#071524'
  ctx.fillRect(0, 0, W, H)

  // Decorative circles
  ;[
    [W - 60, 60, 180, 'rgba(26,157,142,0.08)'],
    [60, H - 60, 130, 'rgba(26,157,142,0.06)'],
    [W / 2, H / 2, 220, 'rgba(26,157,142,0.03)'],
  ].forEach(([cx, cy, r, c]) => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  })

  // Top teal accent bar
  ctx.fillStyle = '#1a9d8e'
  ctx.fillRect(0, 0, W, 8)

  // HOW COME? branding
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 54px system-ui, -apple-system, Arial, sans-serif'
  ctx.fillText('HOW COME?', W / 2, 78)

  ctx.fillStyle = '#1a9d8e'
  ctx.font = '18px system-ui, -apple-system, Arial, sans-serif'
  ctx.fillText('Kerala PSC English Practice', W / 2, 110)

  // Divider
  ctx.strokeStyle = 'rgba(255,255,255,0.1)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(60, 132)
  ctx.lineTo(W - 60, 132)
  ctx.stroke()

  // Big emoji icon
  ctx.font = '80px serif'
  ctx.textAlign = 'center'
  ctx.fillText(icon, W / 2, 235)

  // Score "X / Y"
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 86px system-ui, -apple-system, Arial, sans-serif'
  ctx.fillText(`${score} / ${total}`, W / 2, 340)

  // Percentage
  ctx.fillStyle = '#1a9d8e'
  ctx.font = 'bold 42px system-ui, -apple-system, Arial, sans-serif'
  ctx.fillText(`${pct}% Correct`, W / 2, 398)

  // Motivation
  const msg =
    pct > 90 ? "Outstanding! You're PSC ready!"
    : pct >= 71 ? 'Excellent work! Keep it up!'
    : pct >= 51 ? 'Good effort! Keep practising!'
    : 'Every attempt makes you better!'
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.font = '20px system-ui, -apple-system, Arial, sans-serif'
  ctx.fillText(msg, W / 2, 445)

  // Topic performance
  const showTopics = topicStats.slice(0, 4)
  if (showTopics.length > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.font = '13px system-ui, -apple-system, Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('TOPIC PERFORMANCE', 80, 490)

    const barX = 80, barW = W - 160, barH = 36, barGap = 12
    showTopics.forEach((t, i) => {
      const y = 508 + i * (barH + barGap)
      // BG
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      drawRoundRect(ctx, barX, y, barW, barH, 8)
      ctx.fill()
      // Fill
      const fillW = Math.max(barW * Math.max(t.pct / 100, 0.02), 16)
      ctx.fillStyle = t.pct >= 80 ? '#22c55e' : t.pct >= 50 ? '#f59e0b' : '#ef4444'
      drawRoundRect(ctx, barX, y, fillW, barH, 8)
      ctx.fill()
      // Label
      ctx.fillStyle = '#ffffff'
      ctx.font = '14px system-ui, -apple-system, Arial, sans-serif'
      ctx.textAlign = 'left'
      const label = t.topic.length > 30 ? t.topic.slice(0, 30) + '…' : t.topic
      ctx.fillText(label, barX + 12, y + barH / 2 + 5)
      ctx.textAlign = 'right'
      ctx.fillText(`${t.correct}/${t.total}`, barX + barW - 12, y + barH / 2 + 5)
    })
  }

  // Bottom bar
  ctx.fillStyle = '#0a2e28'
  ctx.fillRect(0, H - 75, W, 75)

  ctx.fillStyle = '#1a9d8e'
  ctx.font = 'bold 22px system-ui, -apple-system, Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('howcome.in', W / 2, H - 38)

  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.font = '13px system-ui, -apple-system, Arial, sans-serif'
  ctx.fillText('Free Kerala PSC English Practice App', W / 2, H - 14)

  return canvas
}

async function shareResult({ score, total, pct, icon, topicStats }) {
  const canvas = generateShareCanvas({ score, total, pct, icon, topicStats })
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      const file = new File([blob], 'howcome-score.png', { type: 'image/png' })
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `HOW COME? Score: ${score}/${total}`,
            text: `I scored ${pct}% on HOW COME! Kerala PSC English Practice\nPractice free at: howcome.in`,
          })
        } catch (e) {
          if (e.name !== 'AbortError') {
            // fallback download
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url; a.download = 'howcome-score.png'; a.click()
            URL.revokeObjectURL(url)
          }
        }
      } else {
        // Desktop fallback — download the image
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url; a.download = 'howcome-score.png'; a.click()
        URL.revokeObjectURL(url)
      }
      resolve()
    }, 'image/png')
  })
}

// PSC-deleted/cancelled questions are flagged with "(~~deleted by psc~~)" in questionText.
// They should never surface in topic/mixed/saved/mistakes quizzes — only when a user
// deliberately practices the exact paper they belong to.
function isDeletedByPsc(q) {
  return typeof q.questionText === 'string' && /deleted by psc/i.test(q.questionText)
}

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Order a pool so a student works through every question before repeats:
// never-practiced first (shuffled), then last-answered-wrong (shuffled),
// then last-answered-right (oldest attempt first).
function prioritizeUnseen(pool, lastOutcome) {
  const unseen = [], wrong = [], right = []
  pool.forEach(q => {
    const o = lastOutcome[q.id]
    if (!o) unseen.push(q)
    else if (!o.correct) wrong.push(q)
    else right.push(q)
  })
  right.sort((a, b) => (lastOutcome[a.id].date || '').localeCompare(lastOutcome[b.id].date || ''))
  return [...shuffle(unseen), ...shuffle(wrong), ...right]
}

function TimerBar({ secs, total }) {
  const pct = (secs / total) * 100
  const color = pct > 50 ? 'var(--accent)' : pct > 20 ? '#f59e0b' : '#ef4444'
  return (
    <div className="w-full rounded-full h-2" style={{ background: 'var(--bg2)' }}>
      <div className="h-2 rounded-full transition-all"
        style={{ width: `${pct}%`, background: color, transition: 'width 1s linear' }} />
    </div>
  )
}

const TIMING_OPTIONS = [15, 20, 25, 30]

function QuizSetup({ onStart, needsSignup }) {
  const [search] = useSearchParams()
  const initPaper = search.get('paper') || ''
  const initTopic = search.get('topic') || ''
  const initMode = search.get('mode') || 'practice'
  const [mode, setMode] = useState(initMode)
  const [paperId, setPaperId] = useState(initPaper)
  const [topicId, setTopicId] = useState(initTopic)
  const [count, setCount] = useState(10)
  const [secsPerQ, setSecsPerQ] = useState(30)
  const { bookmarks } = useBookmarks()
  const { getAllResults, getMistakeIds, getLastOutcomes } = useResults()
  const [lastOutcome, setLastOutcome] = useState({}) // id -> { correct, date } for every practiced question
  const [mistakeIds, setMistakeIds] = useState([]) // capped retry pool (what Start Quiz actually uses)
  const [totalMistakeIds, setTotalMistakeIds] = useState([]) // uncapped — for "X waiting behind the cap"

  // Load past-mistake question IDs (localStorage + Firestore if logged in)
  useEffect(() => {
    let alive = true
    getAllResults().then(results => {
      if (!alive) return
      setMistakeIds(getMistakeIds(results))
      setTotalMistakeIds(getMistakeIds(results, { cap: null }))
      setLastOutcome(getLastOutcomes(results))
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const years = [...new Set(papers.map(p => p.year))].sort().reverse()
  const [year, setYear] = useState('')

  const paperYear = useMemo(() => {
    const m = {}
    papers.forEach(p => { m[p.id] = p.year })
    return m
  }, [])

  // Topic counts follow the selected year so Year + Topic can be combined
  const allTopics = useMemo(() => {
    const map = {}
    questions.forEach(q => {
      if (!q.topic) return
      if (year && paperYear[q.paperId] !== year) return
      map[q.topic] = (map[q.topic] || 0) + 1
    })
    return Object.entries(map).sort((a, b) => a[0].localeCompare(b[0]))
  }, [year, paperYear])

  // Drop a selected topic that has no questions in the newly chosen year
  useEffect(() => {
    if (topicId && !allTopics.some(([t]) => t === topicId)) setTopicId('')
  }, [allTopics, topicId])

  const filteredPapers = useMemo(() =>
    papers.filter(p => !year || p.year === year), [year])

  // Raw bookmark/mistake counts include PSC-cancelled questions, but those
  // are always excluded from the actual quiz pool (see isDeletedByPsc below)
  // except when drilling one exact paper. Track the *usable* counts
  // separately so the mode cards never promise more than Start Quiz can
  // actually deliver.
  const needExtra = useMemo(() => bookmarks.some(id => !BASE_IDS.has(id)), [bookmarks])
  const { extra } = useExtraQuestions(needExtra, bookmarks, BASE_IDS)
  const savedBank = useMemo(() => extra.length ? [...ALL_QUESTIONS, ...extra] : ALL_QUESTIONS, [extra])
  const usableBookmarkCount = useMemo(
    () => savedBank.filter(q => bookmarks.includes(q.id) && !isDeletedByPsc(q)).length,
    [bookmarks, savedBank]
  )
  const usableMistakeCount = useMemo(
    () => ALL_QUESTIONS.filter(q => mistakeIds.includes(q.id) && !isDeletedByPsc(q)).length,
    [mistakeIds]
  )
  // Uncapped usable count — lets the card explain why "to retry" can stay
  // pinned at the cap (e.g. 50) even after clearing some: there are more
  // than `cap` questions currently wrong, so fixed ones are immediately
  // backfilled by the next-most-recent misses waiting behind the cutoff.
  const usableTotalMistakeCount = useMemo(
    () => ALL_QUESTIONS.filter(q => totalMistakeIds.includes(q.id) && !isDeletedByPsc(q)).length,
    [totalMistakeIds]
  )

  const availableQs = useMemo(() => {
    // Deleted/cancelled PSC questions only allowed when practicing that exact paper
    // (paperId selected, no topic mixing) — never in topic, mixed, saved or mistakes pools.
    const isExactPaperOnly = !!paperId && !topicId
    const stripDeleted = qs => isExactPaperOnly ? qs : qs.filter(q => !isDeletedByPsc(q))

    if (mode === 'saved') {
      return stripDeleted(savedBank.filter(q => bookmarks.includes(q.id)))
    }
    if (mode === 'mistakes') {
      return stripDeleted(ALL_QUESTIONS.filter(q => mistakeIds.includes(q.id)))
    }
    return stripDeleted(questions.filter(q =>
      (!paperId || q.paperId === paperId) &&
      (!year || paperYear[q.paperId] === year) &&
      (!topicId || q.topic === topicId)
    ))
  }, [paperId, topicId, year, paperYear, mode, bookmarks, mistakeIds, savedBank])

  // When a topic is pre-selected, default count to all questions in that topic
  useEffect(() => {
    if (topicId) setCount(availableQs.length || 10)
  }, [topicId, availableQs.length])

  function handleStart() {
    let pool = [...availableQs]
    if (!paperId && mode !== 'browse' && mode !== 'saved' && mode !== 'mistakes') {
      pool = prioritizeUnseen(pool, lastOutcome)
      pool = pool.slice(0, Math.min(count, pool.length))
      pool = shuffle(pool) // mix the chosen set so new/retry questions aren't grouped
    }
    const playMode = (mode === 'saved' || mode === 'mistakes') ? 'practice' : mode
    onStart({ questions: pool, mode: playMode, secsPerQ })
  }

  const isBrowse = mode === 'browse'

  // Practice coverage for the current pool (topic/mixed modes)
  const coverage = useMemo(() => {
    let fresh = 0, retry = 0, done = 0
    availableQs.forEach(q => {
      const o = lastOutcome[q.id]
      if (!o) fresh++
      else if (!o.correct) retry++
      else done++
    })
    return { fresh, retry, done }
  }, [availableQs, lastOutcome])

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <h1 className="font-bold text-2xl mb-6">Start Quiz</h1>

      {/* Mode */}
      <div className="mb-5">
        <div className="text-sm font-medium mb-2">Quiz Mode</div>
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'practice', label: '📖 Practice', sub: 'No timer · Explanations' },
            { id: 'timed', label: '⏱ Timed', sub: 'Timer per question' },
            { id: 'saved', label: '🔖 Saved', sub: bookmarks.length === 0
              ? 'No bookmarks yet'
              : usableBookmarkCount === 0
                ? `All ${bookmarks.length} cancelled by PSC`
                : usableBookmarkCount < bookmarks.length
                  ? `${usableBookmarkCount} usable (${bookmarks.length - usableBookmarkCount} cancelled)`
                  : `${bookmarks.length} bookmarked` },
            { id: 'mistakes', label: '❌ Mistakes', sub: (() => {
              if (mistakeIds.length === 0) return 'No mistakes yet'
              if (usableMistakeCount === 0) return `All ${mistakeIds.length} cancelled by PSC`
              const cancelledNote = usableMistakeCount < mistakeIds.length
                ? ` (${mistakeIds.length - usableMistakeCount} cancelled)`
                : ''
              // usableTotalMistakeCount can exceed usableMistakeCount because the
              // retry pool is capped — clearing some just pulls in the next-most-
              // recent misses waiting behind the cap, so the count can stay put.
              const capNote = usableTotalMistakeCount > usableMistakeCount
                ? ` of ${usableTotalMistakeCount}`
                : ''
              return `${usableMistakeCount}${capNote} to retry${cancelledNote}`
            })() },
          ].map(m => (
            <button key={m.id} onClick={() => setMode(m.id)}
              className="p-3 rounded-xl text-left border-2 transition-all"
              style={{
                borderColor: mode === m.id ? 'var(--accent)' : 'var(--border)',
                background: mode === m.id ? 'var(--bg2)' : 'var(--surface)',
                opacity: (m.id === 'saved' && usableBookmarkCount === 0) || (m.id === 'mistakes' && usableMistakeCount === 0) ? 0.5 : 1,
              }}>
              <div className="font-medium text-sm">{m.label}</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>{m.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Timing selector — only for timed mode */}
      {mode === 'timed' && (
        <div className="mb-5">
          <div className="text-sm font-medium mb-2">Seconds per Question</div>
          <div className="grid grid-cols-4 gap-2">
            {TIMING_OPTIONS.map(t => (
              <button key={t} onClick={() => setSecsPerQ(t)}
                className="py-2 rounded-lg text-sm font-semibold border-2 transition-all"
                style={{
                  borderColor: secsPerQ === t ? 'var(--accent)' : 'var(--border)',
                  background: secsPerQ === t ? 'var(--bg2)' : 'var(--surface)',
                  color: secsPerQ === t ? 'var(--text)' : 'var(--text2)',
                }}>
                {t}s
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Compact filter row — Topic / Year / Paper in one line */}
      <div className="mb-5">
        <div className="text-sm font-medium mb-2">Filter (optional)</div>
        <div className="grid grid-cols-3 gap-2">
          <Dropdown
            value={topicId}
            onChange={v => { setTopicId(v); setPaperId('') }}
            placeholder="Topic"
            options={[
              { value: '', label: 'All Topics' },
              ...allTopics.map(([t, c]) => ({ value: t, label: `${t} (${c})` })),
            ]}
          />
          <Dropdown
            value={year}
            onChange={v => { setYear(v); setPaperId('') }}
            placeholder="Year"
            options={[
              { value: '', label: 'All Years' },
              ...years.map(y => ({ value: y, label: y })),
            ]}
          />
          <Dropdown
            value={paperId}
            onChange={v => { setPaperId(v); setTopicId('') }}
            placeholder="Paper"
            options={[
              { value: '', label: 'All Papers' },
              ...filteredPapers.map(p => ({
                value: p.id,
                label: `${p.post || p.id} (${p.year})${p.paperCode ? ` · ${p.paperCode}` : ''}`,
              })),
            ]}
          />
        </div>
      </div>

      {/* Count slider — hidden for paper-specific, browse, saved and mistakes modes */}
      {!paperId && !isBrowse && mode !== 'saved' && mode !== 'mistakes' && (
        <div className="mb-6">
          {(() => {
            const sliderMax = topicId ? availableQs.length : Math.max(50, availableQs.length)
            const sliderMin = Math.min(5, sliderMax)
            const safePct = sliderMax <= sliderMin ? 100 : ((count - sliderMin) / (sliderMax - sliderMin)) * 100
            return (
              <>
                <div className="text-sm font-medium mb-2">Number of Questions: {count}</div>
                <input type="range" min={sliderMin} max={sliderMax} step={1}
                  value={Math.min(count, sliderMax)}
                  onChange={e => setCount(+e.target.value)}
                  className="w-full quiz-range-slider"
                  style={{ '--slider-pct': `${safePct}%` }} />
                <div className="flex justify-between text-xs mt-1" style={{ color: 'var(--text2)' }}>
                  <span>{sliderMin}</span><span>{sliderMax}</span>
                </div>
              </>
            )
          })()}
        </div>
      )}

      <div className="text-sm mb-1 font-semibold" style={{ color: 'var(--accent)' }}>
        {availableQs.length} questions available
      </div>
      {!paperId && !isBrowse && mode !== 'saved' && mode !== 'mistakes' && availableQs.length > 0 && (
        <div className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
          🆕 {coverage.fresh} not practiced · 🔁 {coverage.retry} to retry · ✅ {coverage.done} correct
          {coverage.fresh > 0 ? ' — new questions come first' : ' — all practiced! Retry & oldest come first'}
        </div>
      )}
      {mode === 'saved' && bookmarks.length > usableBookmarkCount && (
        <div className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
          {bookmarks.length - usableBookmarkCount} of your {bookmarks.length} bookmarked question{bookmarks.length - usableBookmarkCount === 1 ? '' : 's'} {bookmarks.length - usableBookmarkCount === 1 ? 'was' : 'were'} later cancelled by PSC in the Final Answer Key, so {bookmarks.length - usableBookmarkCount === 1 ? "it isn't" : "they aren't"} included here.
        </div>
      )}
      {mode === 'mistakes' && mistakeIds.length > usableMistakeCount && (
        <div className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
          {mistakeIds.length - usableMistakeCount} of your {mistakeIds.length} past mistake{mistakeIds.length - usableMistakeCount === 1 ? '' : 's'} {mistakeIds.length - usableMistakeCount === 1 ? 'was' : 'were'} later cancelled by PSC in the Final Answer Key, so {mistakeIds.length - usableMistakeCount === 1 ? "it isn't" : "they aren't"} included here.
        </div>
      )}
      {mode === 'mistakes' && usableTotalMistakeCount > usableMistakeCount && (
        <div className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
          You're currently getting {usableTotalMistakeCount} questions wrong in total — only the {usableMistakeCount} most recent are queued here at once. Clear some and the next-oldest ones move in, so this count can stay the same even as you improve.
        </div>
      )}
      {!(mode === 'saved' && bookmarks.length > usableBookmarkCount) &&
       !(mode === 'mistakes' && mistakeIds.length > usableMistakeCount) &&
       !(mode === 'mistakes' && usableTotalMistakeCount > usableMistakeCount) && (
        <div className="mb-3" />
      )}

      {needsSignup && !isBrowse ? (
        <div className="p-4 rounded-xl text-center" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="text-2xl mb-1">👋</div>
          <div className="font-semibold text-sm mb-2">Sign up to start practicing</div>
          <div className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
            Just create an account first.
          </div>
          <Link to="/register"
            className="inline-block w-full py-2.5 rounded-xl font-semibold text-sm"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>
            Sign Up →
          </Link>
          <div className="text-xs mt-2">
            <Link to="/login" style={{ color: 'var(--accent)' }}>Already have an account? Log in</Link>
          </div>
        </div>
      ) : (
        <button onClick={handleStart} disabled={availableQs.length === 0}
          className="w-full py-3 rounded-xl font-semibold text-sm"
          style={{ background: 'var(--accent)', color: 'var(--accent-text)', opacity: availableQs.length === 0 ? 0.5 : 1 }}>
          {isBrowse ? 'Browse Questions →' : 'Start Quiz →'}
        </button>
      )}
    </div>
  )
}

// Result icons for 5 score bands
function QuizResult({ questions, answers, onRetry, onHome, streakMilestone, homeLabel = 'New Quiz' }) {
  const [reviewIdx, setReviewIdx] = useState(0)
  const [showConfetti, setShowConfetti] = useState(false)
  const [showFire, setShowFire] = useState(false)
  const [sharing, setSharing] = useState(false)
  const { user } = useAuth()

  const score = answers.filter((a, i) =>
    questions[i].correctAnswer && a === questions[i].correctAnswer
  ).length
  const answered = answers.filter(Boolean).length
  const pct = Math.round((score / questions.length) * 100)
  // Near-perfect/perfect scores get the bigger, gold-tinted burst instead of
  // the standard one — the same animation every time stops feeling earned.
  const confettiTier = pct > 90 ? 'big' : 'normal'

  // Fire confetti for scores >= 71%
  useEffect(() => {
    if (pct < 71) playChime('finish')
    if (pct >= 71) {
      setShowConfetti(true)
      playChime(confettiTier)
      const t = setTimeout(() => setShowConfetti(false), 4000)
      return () => clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pct])

  // Separate ember burst for hitting a streak milestone this session
  useEffect(() => {
    if (streakMilestone) {
      setShowFire(true)
      playChime('fire')
      const t = setTimeout(() => setShowFire(false), 3500)
      return () => clearTimeout(t)
    }
  }, [streakMilestone])

  // Topic breakdown for this quiz
  const topicStats = useMemo(() => {
    const stats = {}
    questions.forEach((q, i) => {
      const topic = q.topic || 'General'
      if (!stats[topic]) stats[topic] = { correct: 0, total: 0 }
      stats[topic].total++
      if (answers[i] === q.correctAnswer) stats[topic].correct++
    })
    return Object.entries(stats)
      .map(([topic, { correct, total }]) => ({ topic, correct, total, pct: Math.round((correct / total) * 100) }))
      .sort((a, b) => a.pct - b.pct)
  }, [questions, answers])

  const weakTopics = topicStats.filter(t => t.pct < 60 && t.total >= 1)
  const strongTopics = topicStats.filter(t => t.pct >= 80 && t.total >= 1)

  // 5-band icon
  const icon = pct > 90 ? '🏆' : pct >= 71 ? '🎉' : pct >= 51 ? '📚' : pct >= 31 ? '💪' : '😓'
  const message = pct > 90 ? 'Outstanding! Excellent work!' : pct >= 71 ? 'Great job! Keep it up.' : pct >= 51 ? 'Good effort — keep practising!' : pct >= 31 ? 'You\'re getting there — keep going!' : 'Don\'t give up — practice more!'

  const q = questions[reviewIdx]
  const userAns = answers[reviewIdx]
  const correct = q?.correctAnswer
  const opts = q ? optionRows(q) : []

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <Confetti active={showConfetti} tier={confettiTier} />
      <Confetti active={showFire} variant="fire" tier={confettiTier} />

      {/* Score card */}
      <div className="card rounded-2xl p-6 text-center mb-4">
        <div className="text-5xl mb-3">{icon}</div>
        <h2 className="text-2xl font-bold mb-1">
          {questions[0]?.correctAnswer ? `${score} / ${questions.length}` : `${answered} answered`}
        </h2>
        {questions[0]?.correctAnswer && <ScoreRing pct={pct} />}
        <p style={{ color: 'var(--text2)' }} className="text-sm">{message}</p>
        {streakMilestone && (
          <div
            className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 rounded-full text-sm font-semibold"
            style={{ background: 'rgba(255,107,53,0.14)', color: '#ff6b35' }}
          >
            🔥 {streakMilestone}-day streak!
          </div>
        )}
        <div className="flex gap-3 mt-5 justify-center flex-wrap">
          <button onClick={onRetry} className="px-4 py-2 rounded-lg text-sm font-medium"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>
            Try Again
          </button>
          <button onClick={onHome} className="px-4 py-2 rounded-lg text-sm font-medium"
            style={{ background: 'var(--bg2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
            {homeLabel}
          </button>
          {questions[0]?.correctAnswer && (
            <button
              onClick={async () => {
                setSharing(true)
                await shareResult({ score, total: questions.length, pct, icon, topicStats })
                setSharing(false)
              }}
              disabled={sharing}
              className="px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5"
              style={{
                background: 'rgba(26,157,142,0.15)',
                color: 'var(--accent)',
                border: '1px solid var(--accent)',
                opacity: sharing ? 0.65 : 1,
                touchAction: 'manipulation',
              }}
            >
              {sharing ? '⏳ Preparing…' : '📤 Share Result'}
            </button>
          )}
        </div>
      </div>

      {/* Topic breakdown */}
      {topicStats.length > 0 && (
        <div className="card rounded-2xl p-4 mb-4">
          <h3 className="font-bold text-sm mb-3">Topic Breakdown</h3>
          <div className="space-y-2">
            {topicStats.map(({ topic, correct, total, pct: tPct }) => (
              <div key={topic}>
                <div className="flex justify-between text-xs mb-1">
                  <span style={{ color: 'var(--text)' }} className="truncate pr-2">{topic}</span>
                  <span className="shrink-0 font-semibold" style={{ color: tPct >= 80 ? 'var(--accent-green)' : tPct >= 50 ? '#f59e0b' : '#ef4444' }}>
                    {correct}/{total}
                  </span>
                </div>
                <div className="w-full rounded-full h-1.5" style={{ background: 'var(--bg2)' }}>
                  <div className="h-1.5 rounded-full transition-all"
                    style={{
                      width: `${tPct}%`,
                      background: tPct >= 80 ? 'var(--accent-green)' : tPct >= 50 ? '#f59e0b' : '#ef4444'
                    }} />
                </div>
              </div>
            ))}
          </div>

          {weakTopics.length > 0 && (
            <div className="mt-3 p-3 rounded-xl text-xs" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)' }}>
              🔴 Focus on: {weakTopics.map(t => t.topic).join(', ')}
            </div>
          )}
        </div>
      )}

      {/* Guest signup prompt */}
      {!user && (
        <div className="card rounded-2xl p-4 mb-4" style={{ border: '1px solid var(--accent)' }}>
          <p className="text-sm font-semibold mb-1">Track your progress permanently</p>
          <p className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
            Sign up to save your weak topics across all quizzes and see your improvement over time.
          </p>
          <Link to="/register"
            className="block text-center py-2 rounded-lg text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>
            Sign Up →
          </Link>
        </div>
      )}

      {/* Fix 6: Single question review with Prev/Next */}
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-bold">Review</h3>
        <span className="text-xs" style={{ color: 'var(--text2)' }}>
          Q{reviewIdx + 1} of {questions.length}
        </span>
      </div>

      {/* Number jump bar */}
      <div className="flex gap-1 overflow-x-auto py-1 mb-4">
        {questions.map((_, i) => {
          const ans = answers[i]
          const isCorrect = ans && questions[i].correctAnswer && ans === questions[i].correctAnswer
          const isWrong = ans && questions[i].correctAnswer && ans !== questions[i].correctAnswer
          return (
            <button key={i} onClick={() => setReviewIdx(i)}
              className="shrink-0 w-7 h-7 rounded text-xs font-semibold"
              style={{
                background: i === reviewIdx ? 'var(--accent)' : isCorrect ? 'var(--accent-green)' : isWrong ? '#ef4444' : 'var(--bg2)',
                color: (i === reviewIdx || isCorrect || isWrong) ? 'white' : 'var(--text2)',
              }}>
              {i + 1}
            </button>
          )
        })}
      </div>

      {/* Single question */}
      {q && (
        <div className="card rounded-xl p-4">
          <PaperSource q={q} className="mb-1" />
          <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text2)' }}>
            Q{q.questionNumber || (reviewIdx + 1)}{q.topic ? ` • ${q.topic}` : ''}
          </div>
          <div className="text-sm font-medium mb-3">
            <QuestionImages q={q} />
            <QuestionText text={q.questionText} />
          </div>
          <QuestionNote q={q} className="mb-3" />
          <div className="space-y-1 mb-3">
            {opts.map(([letter, text]) => {
              let style = { background: 'var(--bg2)', color: 'var(--text)', border: '1px solid var(--border)' }
              let icon = null
              if (correct && letter === correct) {
                style = { background: 'rgba(34,197,94,0.12)', color: 'var(--text)', border: '1px solid var(--accent-green)' }
                icon = <span className="ml-auto shrink-0" style={{ color: 'var(--accent-green)' }}>✓</span>
              } else if (userAns === letter && letter !== correct) {
                style = { background: 'rgba(239,68,68,0.12)', color: 'var(--text)', border: '1px solid #ef4444' }
                icon = <span className="ml-auto shrink-0" style={{ color: '#ef4444' }}>✗</span>
              }
              return (
                <div key={letter} className="px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-2" style={style}>
                  <OmrBubble small letter={letter} state={bubbleState({ chosen: userAns === letter, isRight: !!correct && letter === correct, revealed: !!correct })} />
                  <span>{renderWithUnderlines(text || '')}</span>{icon}
                </div>
              )
            })}
          </div>
          {q.explanation && (
            <div className="rounded-lg overflow-hidden text-xs"
              style={{ border: '1px solid var(--border)' }}>
              <ExplanationBlock explanation={q.explanation} />
            </div>
          )}
        </div>
      )}

      {/* Prev / Next through the review — same pill style as the live quiz nav */}
      <div className="flex gap-2 mt-4">
        <button onClick={() => setReviewIdx(i => Math.max(0, i - 1))} disabled={reviewIdx === 0}
          className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
          style={{ background: 'var(--bg2)', border: '1px solid var(--border)', color: reviewIdx === 0 ? 'var(--text2)' : 'var(--text)', opacity: reviewIdx === 0 ? 0.5 : 1 }}>
          ← Previous
        </button>
        <button onClick={() => setReviewIdx(i => Math.min(questions.length - 1, i + 1))} disabled={reviewIdx === questions.length - 1}
          className="flex-1 py-2.5 rounded-xl font-semibold text-sm"
          style={{ background: 'var(--accent)', color: 'var(--accent-text)', border: 'none', opacity: reviewIdx === questions.length - 1 ? 0.5 : 1 }}>
          Next →
        </button>
      </div>
    </div>
  )
}

/**
 * preset  — { questions, mode, secsPerQ }: skip the setup screen and start
 *           this set straight away (used by the per-topic practice page).
 * onExit  — called instead of returning to the setup screen (Save & Exit,
 *           or the result screen's back button) when Quiz is embedded.
 */
export default function Quiz({ preset = null, onExit = null, exitLabel = 'New Quiz' } = {}) {
  const [quizState, setQuizState] = useState('setup')
  const [quizData, setQuizData] = useState(null)
  const [current, setCurrent] = useState(0)
  const [answers, setAnswers] = useState([])
  const [selected, setSelected] = useState(null)
  const [revealed, setRevealed] = useState(false)
  const [timeLeft, setTimeLeft] = useState(30)
  const [timedOut, setTimedOut] = useState(false)
  const [showConfetti, setShowConfetti] = useState(false)
  const [vibratingOption, setVibratingOption] = useState(null)
  const [combo, setCombo] = useState(0) // correct answers in a row, shown from 3 up
  const [streakMilestone, setStreakMilestone] = useState(null)
  const [showPalette, setShowPalette] = useState(false)
  const { saveResult } = useResults()
  const { toggle: toggleBookmark, isBookmarked } = useBookmarks()
  const { updateStreak } = useStreak()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  // Set when the user arrived here from a Search result card.
  const fromSearch = typeof location.state?.fromSearch === 'string' ? location.state.fromSearch : null

  function backToSearch() {
    // Prefer a real history step back so the results page comes back exactly
    // as it was; fall back to rebuilding the URL if there's no history entry.
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate(`/search${fromSearch || ''}`)
  }

  const needsSignup = !user

  const isTimed = quizData?.mode === 'timed'
  const isBrowse = quizData?.mode === 'browse'
  const q = quizData?.questions[current]
  const secsPerQ = quizData?.secsPerQ || 30

  // Auto-start when a single questionId is passed (from Search page, or a
  // shared link — e.g. a Telegram poll pointing at one model question).
  // Checks the regular PSC question bank first, then the model-paper bank,
  // so both /quiz?questionId=176-2025-M-Q81 and
  // /quiz?questionId=HC-DAILY-2026-08-01-Q5 work as deep links (signed-in users only).
  useEffect(() => {
    const qid = searchParams.get('questionId')
    if (!qid) return
    const found = questions.find(q => q.id === qid) || modelQuestions.find(q => q.id === qid)
    if (found) { handleStart({ questions: [found], mode: 'browse', secsPerQ: 30 }); return }
    // Malayalam / subject (Full 100) question — e.g. opened from Saved
    let alive = true
    loadExtraQuestions([qid]).then(list => {
      const q = alive && list.find(x => x.id === qid)
      if (q) handleStart({ questions: [q], mode: 'browse', secsPerQ: 30 })
    })
    return () => { alive = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Embedded: start the preset set immediately.
  useEffect(() => {
    if (preset) handleStart(preset)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Auto-reveal in browse mode
  useEffect(() => {
    if (isBrowse && quizState === 'quiz') setRevealed(true)
  }, [current, isBrowse, quizState])

  // Clock tick for the last 5 seconds of a timed question
  useEffect(() => {
    if (quizState === 'quiz' && isTimed && !timedOut && selected === null && timeLeft > 0 && timeLeft <= 5) playChime('tick')
  }, [quizState, isTimed, timeLeft, timedOut, selected])

  // Timer — stops when answer is selected or timed out
  useEffect(() => {
    if (quizState !== 'quiz' || !isTimed || timedOut || selected !== null) return
    if (timeLeft <= 0) { setTimedOut(true); return }
    const id = setTimeout(() => setTimeLeft(t => t - 1), 1000)
    return () => clearTimeout(id)
  }, [quizState, isTimed, timeLeft, timedOut, selected])

  function handleStart({ questions, mode, secsPerQ }) {
    if (mode !== 'browse' && needsSignup) return // must be signed up
    if (questions.length === 0) return
    setQuizData({ questions, mode, secsPerQ })
    setAnswers(new Array(questions.length).fill(null))
    setCurrent(0)
    setSelected(null)
    setRevealed(false)
    setTimeLeft(secsPerQ)
    setTimedOut(false)
    setCombo(0)
    setQuizState('quiz')
  }

  // Sound, confetti and the "in a row" badge once the answer is known
  function celebrate(letter) {
    if (!q?.correctAnswer) return
    if (letter !== q.correctAnswer) { setCombo(0); playChime('wrong'); return }
    const marked = [...answers]
    marked[current] = letter
    const run = runLength(quizData.questions, marked, current)
    setCombo(run)
    setShowConfetti(true)
    playChime('combo', run)
    setTimeout(() => setShowConfetti(false), 3000)
  }

  // Fix 3: No reveal on select in timed mode
  function handleSelect(letter) {
    if (revealed || timedOut) return
    // Unlock the Web Audio context here, on a real tap — the streak/result
    // chimes fire later from useEffects (after an async Firestore write),
    // which is too late for browsers to grant audio permission from scratch.
    unlockAudio()
    setSelected(letter)
    setAnswers(prev => { const next = [...prev]; next[current] = letter; return next })
    // Vibration feedback (haptic + CSS) — respects the Settings toggle
    tap(30)
    setVibratingOption(letter)
    setTimeout(() => setVibratingOption(null), 350)
    // Timed mode shows the answer straight away; practice waits for Check Answer
    if (isTimed) celebrate(letter)
    else playChime('select')
  }

  function handleCheck() {
    setRevealed(true)
    celebrate(selected)
  }

  function handleNext() {
    if (current + 1 >= quizData.questions.length) {
      if (isBrowse) return // Browse mode doesn't go to result
      // Save results + update streak before showing result screen
      const finalAnswers = [...answers]
      finalAnswers[current] = selected ?? answers[current]
      saveResult(quizData.questions, finalAnswers, quizData.mode)
      // Non-blocking — the result screen shouldn't wait on this, and the
      // fire burst just fires a beat later once the streak is confirmed.
      updateStreak().then(updated => {
        if (updated?.isNewDay && isStreakMilestone(updated.currentStreak)) {
          setStreakMilestone(updated.currentStreak)
        }
      })
      setQuizState('result')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    // Use the same restore logic as backward navigation. Previously this reset
    // `revealed` to false unconditionally, so returning forward to an already
    // answered question re-rendered it as unattended.
    goToQuestion(current + 1)
  }

  // Fix 6: Previous question navigation
  function handlePrev() {
    if (current === 0) return
    goToQuestion(current - 1)
  }

  // Save & Exit — lets a quiz (esp. a long Mistakes retry pool) be left
  // partway through. Only the questions actually attended get saved, so an
  // unanswered question keeps whatever outcome it already had in history
  // instead of being recorded as a fresh wrong answer. This is what lets the
  // Mistakes count shrink even when you don't finish all of them in one go.
  function handleSaveExit() {
    const finalAnswers = [...answers]
    finalAnswers[current] = selected ?? answers[current]
    const attended = finalAnswers
      .map((ans, i) => ({ ans, q: quizData.questions[i] }))
      .filter(({ ans }) => ans != null)

    if (attended.length > 0) {
      saveResult(attended.map(a => a.q), attended.map(a => a.ans), quizData.mode)
      updateStreak()
    }
    setStreakMilestone(null)
    setQuizData(null)
    if (onExit) { onExit(); return }
    setQuizState('setup')
  }

  // Jump directly to any question (practice + browse — free navigation,
  // same idea as the Mock exam's question palette). Not used in timed mode,
  // which is a one-way, per-question-timer flow.
  function goToQuestion(i) {
    setCurrent(i)
    setCombo(0)
    setSelected(answers[i] ?? null)
    setRevealed(isBrowse || (!isTimed && answers[i] !== null))
    setTimedOut(false)
    setTimeLeft(secsPerQ)
    setShowPalette(false)
  }

  if (needsSignup && !preset) {
    return (
      <SignupGate
        title="Sign up to practice questions"
        subtitle="Quizzes and shared questions need a free account."
      />
    )
  }

  const backToSearchBtn = fromSearch !== null && (
    <button onClick={backToSearch}
      className="mb-3 text-sm font-semibold px-3 py-1.5 rounded-lg"
      style={{ color: 'var(--accent)', border: '1px solid var(--border)', background: 'var(--surface)', touchAction: 'manipulation' }}>
      ← Back to search results
    </button>
  )

  if (quizState === 'setup') {
    if (preset) return null
    if (fromSearch === null) return <QuizSetup onStart={handleStart} needsSignup={needsSignup} />
    return (
      <>
        <div className="max-w-2xl mx-auto px-4 pt-6">{backToSearchBtn}</div>
        <QuizSetup onStart={handleStart} needsSignup={needsSignup} />
      </>
    )
  }

  if (quizState === 'result') {
    return (
      <QuizResult
        questions={quizData.questions}
        answers={answers}
        onRetry={() => { setStreakMilestone(null); handleStart(quizData) }}
        onHome={() => { setStreakMilestone(null); if (onExit) onExit(); else setQuizState('setup') }}
        homeLabel={exitLabel}
        streakMilestone={streakMilestone}
      />
    )
  }

  // Active quiz
  const opts = optionRows(q)

  const progress = ((current + 1) / quizData.questions.length) * 100

  // Can advance to next in timed mode without revealing
  const timedCanAdvance = isTimed && (selected !== null || timedOut)
  const isLastQ = current + 1 >= quizData.questions.length

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      <Confetti active={showConfetti} variant="answer" silent />
      {backToSearchBtn}
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3 text-sm sticky top-14 z-10 rounded-lg px-3 py-2 flex-wrap"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <span className="font-semibold" style={{ color: 'var(--text)' }}>Question {current + 1} of {quizData.questions.length}</span>
        <span className="text-xs" style={{ color: 'var(--text2)' }}>{answers.filter(Boolean).length}/{quizData.questions.length} answered</span>
        <span style={{ color: 'var(--accent)' }} className="font-medium">{paperInfo(q.paperId)?.code || q.paperId}</span>
        {!isBrowse && (
          <button onClick={handleSaveExit}
            title="Save your progress and exit — only answered questions are saved"
            className="text-xs font-semibold shrink-0 px-2 py-1 rounded-lg w-full"
            style={{ color: 'var(--accent)', border: '1px solid var(--border)' }}>
            💾 Save & Exit
          </button>
        )}
      </div>

      {/* Progress */}
      <div className="w-full rounded-full h-1.5 mb-4" style={{ background: 'var(--bg2)' }}>
        <div className="h-1.5 rounded-full"
          style={{ width: `${progress}%`, background: 'var(--accent)', transition: 'width 0.3s' }} />
      </div>

      {/* Timer */}
      {isTimed && (
        <div className="mb-4">
          <div className="flex justify-between text-xs mb-1" style={{ color: 'var(--text2)' }}>
            <span>Time</span>
            <span style={{ color: timeLeft <= 10 ? '#ef4444' : 'var(--text2)' }}>{timeLeft}s</span>
          </div>
          <TimerBar secs={timeLeft} total={secsPerQ} />
        </div>
      )}

      {combo >= 3 && (
        <div className="text-center mb-3" role="status">
          <span key={combo} className="combo-in inline-block px-3.5 py-1.5 rounded-full text-sm font-bold"
            style={{ background: 'rgba(255,107,53,0.14)', color: '#ff6b35' }}>
            🔥 {combo} in a row!
          </span>
        </div>
      )}

      {/* Question */}
      <div key={current} className="question-in">
      <div className="card rounded-2xl p-5 mb-4">
        <div className="flex items-start justify-between gap-2 mb-3">
          {paperInfo(q.paperId) ? (
            <div className="min-w-0">
              <PaperSource q={q} />
              {q.topic && (
                <div className="text-xs font-semibold mt-1" style={{ color: 'var(--text2)' }}>{q.topic}</div>
              )}
            </div>
          ) : q.topic && (
            <div className="text-xs font-semibold" style={{ color: 'var(--text2)' }}>
              {q.questionNumber || (current + 1)} • {q.topic}
            </div>
          )}
          <div className="flex items-center gap-2 shrink-0" style={{ marginLeft: 'auto' }}>
            <ReportQuestionButton key={q.id} question={q} />
            <button
              onClick={() => toggleBookmark(q.id)}
              title={isBookmarked(q.id) ? 'Remove bookmark' : 'Bookmark this question'}
              className="shrink-0 text-lg transition-transform active:scale-125"
              style={{ lineHeight: 1 }}>
              {isBookmarked(q.id) ? '🔖' : '🏷️'}
            </button>
          </div>
        </div>
        <QuestionImages q={q} />
        <QuestionText num={!q.topic ? (q.questionNumber || current + 1) : null} text={q.questionText} />
        <QuestionNote q={q} className="mt-3" />
      </div>

      {/* Options — a picture question has them in the picture, so just the four letters in a row */}
      <div className={q.images ? 'grid grid-cols-4 gap-2 mb-4' : 'space-y-2 mb-4'}>
        {opts.map(([letter, text]) => {
          const isSelected = selected === letter
          const isCorrect = q.correctAnswer && letter === q.correctAnswer
          const showFeedback = revealed || (isTimed && selected !== null) || timedOut
          let style = {}
          let icon = null
          if (showFeedback) {
            // Tinted background + colored border — same palette as the Mock exam review:
            // green for correct, red for the option the person picked wrong.
            if (isCorrect) {
              style = { background: 'rgba(34,197,94,0.12)', color: 'var(--text)', borderColor: 'var(--accent-green)' }
              icon = <span className="ml-auto shrink-0" style={{ color: 'var(--accent-green)' }}>✓</span>
            } else if (isSelected && !isCorrect) {
              style = { background: 'rgba(239,68,68,0.12)', color: 'var(--text)', borderColor: '#ef4444' }
              icon = <span className="ml-auto shrink-0" style={{ color: '#ef4444' }}>✗</span>
            } else {
              style = { background: 'var(--bg2)', color: 'var(--text2)', borderColor: 'var(--border)' }
            }
          } else {
            style = isSelected
              ? { background: 'var(--bg2)', color: 'var(--text)', borderColor: 'var(--accent)' }
              : { background: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
          }
          return (
            <button key={letter}
              onClick={() => handleSelect(letter)}
              aria-label={q.images ? `Option ${letter}` : undefined}
              disabled={revealed || (isTimed && selected !== null) || timedOut || isBrowse}
              className={`omr-option w-full ${q.images ? 'justify-center px-2' : 'px-3.5'} py-3 rounded-2xl text-[15px] border${
                showFeedback && isCorrect && isSelected ? ' answer-right' : showFeedback && isSelected && !isBrowse ? ' answer-wrong' : vibratingOption === letter ? ' vibrate' : ''}`}
              style={style}>
              <OmrBubble letter={letter} state={bubbleState({ chosen: isSelected, isRight: isCorrect, revealed: showFeedback })} />
              {!q.images && <span className="leading-snug">{renderWithUnderlines(text || '')}</span>}{icon}
            </button>
          )
        })}
      </div>
      </div>

      {/* Fix 4: Action buttons — single instance, no duplicate */}
      {/* Browse mode: Prev / jump grid / Next */}
      {isBrowse && (
        <div className="flex gap-2 mb-4">
          <button onClick={handlePrev} disabled={current === 0}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--bg2)', border: '1px solid var(--border)', color: current === 0 ? 'var(--text2)' : 'var(--text)', opacity: current === 0 ? 0.5 : 1 }}>
            ← Previous
          </button>
          <button onClick={() => setShowPalette(p => !p)}
            className="rounded-xl px-4 py-2.5 text-sm font-semibold"
            style={{ background: showPalette ? 'var(--accent)' : 'var(--bg2)', border: '1px solid ' + (showPalette ? 'var(--accent)' : 'var(--border)'), color: showPalette ? 'var(--accent-text)' : 'var(--text)' }}>
            ⊞
          </button>
          <button onClick={handleNext} disabled={isLastQ}
            className="flex-1 py-2.5 rounded-xl font-semibold text-sm"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)', border: 'none', opacity: isLastQ ? 0.5 : 1 }}>
            Next →
          </button>
        </div>
      )}

      {/* Timed mode buttons — sequential only, no free jump (per-question timer) */}
      {isTimed && (
        <div className="flex gap-2 mb-4">
          {!timedCanAdvance && (
            <button onClick={handleNext}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
              style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
              Skip
            </button>
          )}
          {timedCanAdvance && (
            <button onClick={handleNext} className="flex-1 py-2.5 rounded-xl font-semibold text-sm"
              style={{ background: 'var(--accent)', color: 'var(--accent-text)', border: 'none' }}>
              {isLastQ ? 'See Results' : 'Next →'}
            </button>
          )}
        </div>
      )}

      {/* Practice mode: Prev / jump grid / Check-Skip-Next, same layout throughout */}
      {!isTimed && !isBrowse && (
        <div className="flex gap-2 mb-4">
          <button onClick={handlePrev} disabled={current === 0}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--bg2)', border: '1px solid var(--border)', color: current === 0 ? 'var(--text2)' : 'var(--text)', opacity: current === 0 ? 0.5 : 1 }}>
            ← Previous
          </button>
          <button onClick={() => setShowPalette(p => !p)}
            className="rounded-xl px-4 py-2.5 text-sm font-semibold"
            style={{ background: showPalette ? 'var(--accent)' : 'var(--bg2)', border: '1px solid ' + (showPalette ? 'var(--accent)' : 'var(--border)'), color: showPalette ? 'var(--accent-text)' : 'var(--text)' }}>
            ⊞
          </button>
          {!revealed ? (
            selected ? (
              <button onClick={handleCheck} className="flex-1 py-2.5 rounded-xl font-semibold text-sm"
                style={{ background: 'var(--accent)', color: 'var(--accent-text)', border: 'none' }}>
                Check Answer
              </button>
            ) : (
              <button onClick={handleNext} className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
                Skip
              </button>
            )
          ) : (
            <button onClick={handleNext} className="flex-1 py-2.5 rounded-xl font-semibold text-sm"
              style={{ background: 'var(--accent)', color: 'var(--accent-text)', border: 'none' }}>
              {isLastQ ? 'See Results' : 'Next →'}
            </button>
          )}
        </div>
      )}

      {/* Question palette — jump to any question, same idea as the Mock exam grid */}
      {showPalette && !isTimed && (
        <div className="card rounded-xl p-3 mb-4">
          <div className="text-xs mb-2 flex gap-4 flex-wrap" style={{ color: 'var(--text2)' }}>
            <span><span style={{ color: 'var(--accent)' }}>●</span> answered</span>
            <span><span style={{ color: 'var(--text2)' }}>○</span> not answered</span>
          </div>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(8, minmax(0, 1fr))' }}>
            {quizData.questions.map((_, i) => {
              const isAns = answers[i] != null
              return (
                <button key={i} onClick={() => goToQuestion(i)}
                  className="rounded text-xs py-1.5 font-semibold"
                  style={{
                    background: i === current ? 'var(--accent)' : isAns ? 'rgba(26,157,142,0.2)' : 'var(--bg2)',
                    color: i === current ? 'var(--accent-text)' : isAns ? 'var(--accent)' : 'var(--text2)',
                    border: '1px solid ' + (isAns ? 'var(--accent)' : 'var(--border)'),
                  }}>
                  {i + 1}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Explanation (practice + browse only) */}
      {(isBrowse || (!isTimed && revealed)) && q.explanation && (
        <div className="mb-4 rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
          <ExplanationBlock explanation={q.explanation} />
        </div>
      )}

      {/* Timed out message */}
      {timedOut && (
        <div className="mb-4 p-3 rounded-xl text-sm text-center" style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444' }}>
          ⏰ Time's up!
        </div>
      )}
    </div>
  )
}
