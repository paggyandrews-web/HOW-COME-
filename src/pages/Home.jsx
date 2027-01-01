import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import papers from '../data/papers.json'
import { useExams } from '../utils/examFeed'
import FlipClock from '../components/FlipClock'
import { useStreak } from '../hooks/useStreak'
import { formatExamMode } from '../utils/examMode'
import { policyLinks } from '../utils/policyLinks'
import { listPurchases, isAndroidApp, STORE_OPEN } from '../utils/shop'
import products from '../../functions/products.json'

const FULL_BOOKS = products['pyq-pack-399'].books.length   // shop card count follows the pack (2026-12-03)
// ₹9 any-1-topic-wise-book offer, shown on the shop card until it ends (2026-12-08)
const OFFER = products['topic9-offer-2026']
const offerOn = () => !!OFFER?.offer?.ends && Date.now() < new Date(OFFER.offer.ends).getTime()

const MAX_PINS = 5

// Same channel promoted on the Mock results screen (see Mock.jsx) — kept as
// its own constant here too since Home doesn't share that module.
const TELEGRAM_URL = 'https://t.me/howcomepsc'

function formatTime12h(timeStr) {
  if (!timeStr) return timeStr
  const [h, m] = timeStr.split(':').map(Number)
  const period = h >= 12 ? 'PM' : 'AM'
  const hour = h % 12 || 12
  return `${String(hour).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`
}

/* ── Book + Question Mark illustration ─────────────────────────────── */
function BookIllustration() {
  return (
    <svg viewBox="0 0 160 155" width="145" height="140" xmlns="http://www.w3.org/2000/svg">
      {/* ground glow */}
      <ellipse cx="80" cy="138" rx="48" ry="8" fill="rgba(0,188,170,0.12)" />

      {/* left page */}
      <path d="M18 60 Q18 50 28 50 L76 50 L76 108 L18 108 Z"
            fill="rgba(0,188,170,0.07)" stroke="rgba(0,188,170,0.45)" strokeWidth="1.5"/>
      <line x1="28" y1="63" x2="66" y2="63" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>
      <line x1="28" y1="70" x2="66" y2="70" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>
      <line x1="28" y1="77" x2="66" y2="77" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>
      <line x1="28" y1="84" x2="66" y2="84" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>
      <line x1="28" y1="91" x2="52" y2="91" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>

      {/* right page */}
      <path d="M84 50 L132 50 Q142 50 142 60 L142 108 L84 108 Z"
            fill="rgba(0,188,170,0.07)" stroke="rgba(0,188,170,0.45)" strokeWidth="1.5"/>
      <line x1="94" y1="63" x2="132" y2="63" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>
      <line x1="94" y1="70" x2="132" y2="70" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>
      <line x1="94" y1="77" x2="132" y2="77" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>
      <line x1="94" y1="84" x2="132" y2="84" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>
      <line x1="94" y1="91" x2="118" y2="91" stroke="rgba(0,188,170,0.28)" strokeWidth="1"/>

      {/* spine */}
      <path d="M76 50 L84 50 L84 108 L76 108 Z" fill="rgba(0,188,170,0.35)"/>

      {/* bottom shelf */}
      <rect x="14" y="107" width="132" height="7" rx="3.5" fill="rgba(0,188,170,0.2)"/>

      {/* question-mark halo */}
      <circle cx="80" cy="26" r="24" fill="rgba(0,188,170,0.08)"/>
      <circle cx="80" cy="26" r="16" fill="rgba(0,188,170,0.06)"/>

      {/* question mark */}
      <text x="80" y="36" textAnchor="middle"
            fontSize="30" fontWeight="900" fontFamily="Georgia,serif"
            fill="rgba(0,220,200,0.95)">?</text>

      {/* sparkle dots */}
      <circle cx="14" cy="44" r="2"   fill="rgba(0,188,170,0.55)"/>
      <circle cx="148" cy="58" r="1.5" fill="rgba(0,188,170,0.45)"/>
      <circle cx="152" cy="85" r="1"   fill="rgba(0,188,170,0.35)"/>
      <circle cx="8"   cy="78" r="1.5" fill="rgba(0,188,170,0.4)"/>
      <circle cx="144" cy="38" r="1"   fill="rgba(0,188,170,0.35)"/>
    </svg>
  )
}

/* ── Streak tagline — scales with the real week/month count instead of a
   fixed "two weeks" that goes stale the moment you pass day 14 ─────────── */
function streakTagline(days) {
  if (days >= 30) {
    const months = Math.floor(days / 30)
    return months >= 2
      ? `${months} months unstoppable! Legend 🏆`
      : 'Unstoppable! Legend 🏆'
  }
  if (days >= 7) {
    const weeks = Math.floor(days / 7)
    return weeks === 1
      ? 'One full week! Keep it up! 💪'
      : `${weeks} weeks of dedication! ⚡`
  }
  if (days >= 3) return "Building momentum! Don't stop!"
  return 'Great start! Keep the streak alive!'
}

/* ── Circular flame ring for streak ────────────────────────────────── */
function StreakRing({ days }) {
  const SIZE = 70, R = 28
  const C = 2 * Math.PI * R
  const offset = C * (1 - Math.min(days / 30, 1))
  return (
    <div style={{ position: 'relative', width: SIZE, height: SIZE, flexShrink: 0 }}>
      <svg width={SIZE} height={SIZE} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={SIZE/2} cy={SIZE/2} r={R}
                fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4"/>
        <circle cx={SIZE/2} cy={SIZE/2} r={R}
                fill="none" stroke="url(#flameGrad)" strokeWidth="4"
                strokeDasharray={C} strokeDashoffset={offset}
                strokeLinecap="round"/>
        <defs>
          <linearGradient id="flameGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ff6b35"/>
            <stop offset="100%" stopColor="#ffd700"/>
          </linearGradient>
        </defs>
      </svg>
      <div style={{
        position: 'absolute', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        fontSize: 26, lineHeight: 1,
      }}>🔥</div>
    </div>
  )
}

/* ── Day-dot indicators ─────────────────────────────────────────────── */
function StreakDots({ days }) {
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      {[0, 1, 2].map(i => (
        <div key={i} style={{
          width: 28, height: 28, borderRadius: '50%',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: i < Math.min(days, 3) ? 'var(--accent-green)' : 'rgba(255,255,255,0.07)',
          border: i < Math.min(days, 3) ? 'none' : '1.5px dashed rgba(255,255,255,0.18)',
        }}>
          {i < Math.min(days, 3) && (
            <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
              <path d="M2 6.5L5 9.5L11 3.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          )}
        </div>
      ))}
    </div>
  )
}

/* ── Bookmark icon ──────────────────────────────────────────────────── */
function BookmarkIcon({ saved }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24"
      fill={saved ? 'var(--accent)' : 'none'}
      stroke="var(--accent)" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
    </svg>
  )
}

/* ── OMR answer-sheet stub (hero decoration) ───────────────────────── */
const STUB_ANSWERS = ['B', 'D', 'A', 'C', 'B']
function AnswerSheetStub() {
  return (
    <div aria-hidden="true"
      style={{
        position: 'absolute', top: 18, right: 16,
        display: 'grid', gap: 6, padding: '10px 10px 11px',
        borderRadius: 14,
        background: 'color-mix(in oklab, var(--card) 70%, transparent)',
        border: '1px dashed var(--border-strong)',
        transform: 'rotate(4deg)',
      }}>
      {STUB_ANSWERS.map((ans, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <span style={{ width: 12, fontSize: 9, textAlign: 'right', color: 'var(--text2)', fontVariantNumeric: 'tabular-nums' }}>{i + 61}</span>
          {['A', 'B', 'C', 'D'].map(l => (
            <span key={l} className="omr omr-sm" data-state={l === ans ? 'picked' : undefined}
              style={{ width: 15, height: 15, fontSize: 7.5, borderWidth: 1, transform: 'none' }}>{l}</span>
          ))}
        </div>
      ))}
    </div>
  )
}

/* ── Remove dialog ──────────────────────────────────────────────────── */
function RemoveDialog({ exam, onConfirm, onCancel }) {
  if (!exam) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.55)', cursor: 'pointer' }}
      onClick={onCancel}>
      <div className="card rounded-2xl p-5 w-full max-w-sm mx-4"
        onClick={e => e.stopPropagation()}>
        <div className="text-base font-semibold mb-1">Remove from Home?</div>
        <div className="text-sm mb-4" style={{ color: 'var(--text2)' }}>
          {exam.name.split(' / ')[0]}
        </div>
        <div className="flex gap-2">
          <button onClick={onConfirm} className="flex-1 py-2 rounded-lg text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>Remove</button>
          <button onClick={onCancel} className="flex-1 py-2 rounded-lg text-sm font-medium"
            style={{ background: 'var(--bg2)', color: 'var(--text)', border: '1px solid var(--border)' }}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

/* ── Saved exam card ────────────────────────────────────────────────── */
function ExamCard({ exam, saved, onSave, onRequestRemove, savedCount }) {
  const isPast = new Date(exam.date) < new Date(new Date().toDateString())
  const atMax  = !saved && savedCount >= MAX_PINS
  const examDate = new Date(exam.date)

  function handleBookmark(e) {
    e.stopPropagation()
    if (atMax) return
    if (saved) onRequestRemove(exam.id)
    else onSave(exam.id)
  }

  const isToday = examDate.toDateString() === new Date().toDateString()

  return (
    <div className="card rounded-xl p-4"
      style={{
        opacity: exam.cancelled ? 0.5 : isPast ? 0.55 : 1,
        borderLeft: exam.cancelled ? '4px solid #ef4444'
          : saved ? '4px solid var(--accent)' : '4px solid transparent',
        transition: 'border-color 0.3s ease',
      }}>

      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold mb-0.5" style={{ color: 'var(--accent)' }}>
            Sl.{exam.slNo} · {exam.catNo}
          </div>
          {exam.cancelled && (
            <div className="inline-block text-xs font-bold px-2 py-0.5 rounded mb-1"
              style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.4)' }}>
              CANCELLED
            </div>
          )}
          <div className="font-semibold text-sm leading-snug"
            style={{ textDecoration: exam.cancelled ? 'line-through' : 'none' }}>{exam.name}</div>
          {exam.dept && (
            <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>{exam.dept}</div>
          )}
        </div>
        <button type="button" onClick={handleBookmark}
          title={saved ? 'Remove from Home' : atMax ? 'Max 5 saved' : 'Save to Home'}
          className="shrink-0 transition-transform active:scale-110"
          style={{
            opacity: saved ? 1 : atMax ? 0.2 : 0.7,
            pointerEvents: atMax ? 'none' : 'auto',
            padding: '6px 8px', minWidth: '44px', minHeight: '44px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent',
            background: 'none', border: 'none', cursor: 'pointer',
          }}>
          <BookmarkIcon saved={saved} />
        </button>
      </div>

      {/* Full detail grid */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs mb-3">
        <div>
          <span style={{ color: 'var(--text2)' }}>Exam Date: </span>
          <span className="font-medium">
            {examDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            {isToday && <span className="ml-1 font-bold" style={{ color: '#ef4444' }}>TODAY!</span>}
          </span>
        </div>
        <div>
          <span style={{ color: 'var(--text2)' }}>Exam Time: </span>
          <span className="font-medium">{formatTime12h(exam.time)}</span>
        </div>
        <div>
          <span style={{ color: 'var(--text2)' }}>Mode: </span>
          <span className="font-medium">{formatExamMode(exam.mode).label}</span>
          {!formatExamMode(exam.mode).confirmed && (
            <span title={formatExamMode(exam.mode).note}
              style={{ color: 'var(--text2)', marginLeft: 4, cursor: 'help' }}>*</span>
          )}
        </div>
        <div>
          <span style={{ color: 'var(--text2)' }}>Scope: </span>
          <span className="font-medium">{exam.scope}</span>
        </div>
        {exam.admissionFrom && (
          <div>
            <span style={{ color: 'var(--text2)' }}>Admit Card from: </span>
            <span className="font-medium">
              {new Date(exam.admissionFrom).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          </div>
        )}
        {exam.candidates && (
          <div>
            <span style={{ color: 'var(--text2)' }}>Candidates: </span>
            <span className="font-medium">{exam.candidates.toLocaleString('en-IN')}</span>
          </div>
        )}
      </div>

      {/* Countdown */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="text-xs" style={{ color: 'var(--text2)' }}>
          {exam.cancelled ? <span style={{ color: '#ef4444' }}>This exam will not be held</span>
            : isPast ? 'Completed' : 'Time remaining'}
        </div>
        {exam.cancelled
          ? <span className="text-xs px-2 py-1 rounded font-semibold"
              style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444' }}>Cancelled</span>
          : !isPast
          ? <FlipClock dateStr={exam.date} timeStr={exam.time} compact />
          : <span className="text-xs px-2 py-1 rounded font-medium"
              style={{ background: 'var(--bg2)', color: 'var(--text2)' }}>Exam over</span>
        }
      </div>
    </div>
  )
}

/* ══ Main Home page ═════════════════════════════════════════════════ */
/* ── Telegram banner — sits right below the Study Streak card so it's the
   next thing you see on every Home visit, not just after finishing a quiz. */
function TelegramBanner() {
  return (
    <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer"
      className="card rounded-2xl p-3.5 flex items-center gap-3"
      style={{ textDecoration: 'none', color: 'var(--text)' }}>
      <div style={{
        width: 44, height: 44, borderRadius: 14, flexShrink: 0,
        background: 'var(--accent-soft)', color: 'var(--accent)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21.5 4.5 2.8 11.7c-.8.3-.8 1.5.1 1.7l4.6 1.3 1.7 5.4c.2.7 1.1.9 1.6.4l2.6-2.4 4.7 3.5c.6.4 1.4.1 1.6-.6l3.1-14.3c.2-.9-.6-1.6-1.3-1.2z"/>
          <path d="m7.5 14.7 9.7-6.6"/>
        </svg>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="font-semibold text-[15px] leading-tight">Free notes &amp; daily quizzes on Telegram</div>
        <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>
          Free study notes and daily PSC quiz polls.
        </div>
      </div>
      <span className="btn-solid shrink-0 inline-flex items-center h-9 px-4 rounded-full text-xs font-bold">
        Join
      </span>
    </a>
  )
}

/* PSC PYQ Pack card: owners see "My PDF"; everyone else sees the Store (or "coming soon" until it opens).
   Inside the Android app nothing is sold (Google Play billing rules), so non-owners see no card there. */
function ShopCard({ user }) {
  const [owned, setOwned] = useState(false)
  useEffect(() => {
    let live = true
    setOwned(false)
    if (user) listPurchases().then(o => { if (live) setOwned(o.some(x => x.status === 'paid' || x.status === 'verified')) }).catch(() => {})
    return () => { live = false }
  }, [user])
  const android = isAndroidApp()
  if (!owned && android) return null
  const promo = !owned && STORE_OPEN && offerOn()
  const to = owned ? '/purchases' : (STORE_OPEN ? (promo ? '/store?p=topic9-offer-2026' : '/store') : null)
  const inner = (
    <div className="card rounded-2xl p-4 flex items-center gap-3"
      style={{ background: 'radial-gradient(110% 120% at 0% 50%, var(--accent-soft) 0%, transparent 60%), var(--card)' }}>
      <div className="text-2xl" aria-hidden>📚</div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-[15px]">{owned ? 'Your PYQ books are ready' : 'Kerala PSC PYQ Books 2017–2026'}</div>
        <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>
          {owned ? 'Open My PDF to download your personal books.'
            : STORE_OPEN ? `Topic-wise PYQ Pack (${FULL_BOOKS} books, every subject) ₹399 · final answer keys marked.`
            : 'New topic-wise edition coming soon.'}
        </div>
        {promo && <div className="text-xs font-bold mt-1" style={{ color: '#dc2626' }}>🔥 This week only: any 1 topic-wise book for ₹9 – till Sunday midnight</div>}
      </div>
      {to ? <span className="text-sm font-semibold shrink-0" style={{ color: 'var(--accent)' }}>{owned ? 'My PDF →' : 'View →'}</span>
          : <span className="text-xs px-2 py-1 rounded-full font-semibold shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>Soon</span>}
    </div>
  )
  return to ? <Link to={to} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>{inner}</Link> : inner
}

export default function Home() {
  const { user, pinnedExams: pinnedIds, pinExam, unpinExam } = useAuth()
  const { exams } = useExams()
  const navigate = useNavigate()
  const [removeTarget, setRemoveTarget] = useState(null)
  const [streak, setStreak]             = useState(0)
  const [questionCount, setQuestionCount] = useState(null)
  const { getStreak } = useStreak()

  useEffect(() => {
    getStreak().then(s => setStreak(s.currentStreak || 0))
  }, [user])

  // questions.json is ~3MB — load it lazily off the critical render path
  // instead of bundling it into Home's (eager) chunk just for a count.
  useEffect(() => {
    import('../data/questions.json').then(mod => setQuestionCount(mod.default.length))
  }, [])

  function handleUnpin(id) { unpinExam(id); setRemoveTarget(null) }

  // Saved exams: upcoming ones first (soonest on top), finished ones after them (2026-12-03)
  const todayStart = new Date(new Date().toDateString())
  const pinnedExams = exams.filter(e => pinnedIds.includes(e.id))
    .map(e => ({ e, t: new Date(e.date).getTime() || 0 }))
    .sort((a, b) => {
      const pa = a.t < todayStart.getTime(), pb = b.t < todayStart.getTime()
      if (pa !== pb) return pa ? 1 : -1
      return pa ? b.t - a.t : a.t - b.t
    })
    .map(x => x.e)
    .slice(0, 5)
  const removeExamData = removeTarget ? exams.find(e => e.id === removeTarget) : null

  return (
    <div className="max-w-2xl mx-auto px-4 py-5 space-y-3.5">

      {/* ── Hero ──────────────────────────────────────────────────── */}
      <section className="card rounded-[28px] p-5 pb-6 relative overflow-hidden"
        style={{
          background: 'radial-gradient(120% 85% at 100% 0%, var(--accent-soft) 0%, transparent 62%), var(--card)',
        }}>
        <AnswerSheetStub />
        <div style={{ position: 'relative', maxWidth: '62%' }}>
          <h1 className="display" style={{ fontSize: 'clamp(2rem, 9vw, 2.6rem)', lineHeight: 0.98 }}>
            Foundation to PSC English
          </h1>
          <p className="text-sm mt-3 leading-snug" style={{ color: 'var(--text2)' }}>
            {questionCount != null
              ? <><strong style={{ color: 'var(--text)', fontWeight: 600 }}>{questionCount.toLocaleString('en-IN')}</strong> real questions from <strong style={{ color: 'var(--text)', fontWeight: 600 }}>{papers.length}</strong> past PSC papers.</>
              : <>Real questions from <strong style={{ color: 'var(--text)', fontWeight: 600 }}>{papers.length}</strong> past PSC papers.</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 mt-5" style={{ position: 'relative' }}>
          <Link to="/quiz" className="btn-solid inline-flex items-center justify-center px-5 h-11 rounded-full font-semibold text-[15px]"
            style={{ textDecoration: 'none' }}>
            Start a quiz
          </Link>
          <Link to="/papers" className="btn-ghost inline-flex items-center justify-center px-5 h-11 rounded-full font-semibold text-[15px]"
            style={{ textDecoration: 'none' }}>
            Past papers
          </Link>
          <Link to="/gadget" className="btn-solid inline-flex items-center justify-center px-5 h-11 rounded-full font-semibold text-[15px]"
            style={{ textDecoration: 'none', background: '#dc2626', color: '#fff', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 6px 16px -6px rgba(220,38,38,0.45)' }}>
            Exam gadget
          </Link>
        </div>
      </section>


      {/* ── Study Streak card ─────────────────────────────────────── */}
      {streak > 0 && (
        <div className="card rounded-2xl p-4"
          style={{
            background: 'radial-gradient(110% 120% at 0% 50%, rgba(255,107,53,0.14) 0%, transparent 60%), var(--card)',
            borderColor: 'rgba(255,107,53,0.28)',
          }}>
          <div className="flex items-center gap-4">
            <StreakRing days={streak} />
            <div style={{ flex: 1 }}>
              <div className="display" style={{ fontSize: 28, lineHeight: 1, color: 'var(--text)' }}>
                {streak} {streak === 1 ? 'day' : 'days'}
              </div>
              <div className="text-xs mt-1" style={{ color: 'var(--text2)' }}>
                {streakTagline(streak)}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="text-xs font-bold mb-1"
                style={{ color: 'var(--accent)' }}>Study streak</div>
              <div className="text-xs mb-2" style={{ color: 'var(--text2)' }}>
                Don't break it!
              </div>
              <StreakDots days={streak} />
            </div>
          </div>
        </div>
      )}

      {/* ── My Planner ───────────────────────────────────────────── */}
      <Link to="/planner" className="card rounded-2xl p-3.5 flex items-center gap-3"
        style={{ textDecoration: 'none', color: 'var(--text)' }}>
        <div style={{
          width: 44, height: 44, borderRadius: 14, flexShrink: 0,
          background: 'var(--accent-soft)', color: 'var(--accent)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="3" width="16" height="18" rx="3"/>
            <path d="M8 9l1.5 1.5L12 8M8 15.5l1.5 1.5L12 14.5M15 9.5h1.5M15 16h1.5"/>
          </svg>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="font-semibold text-[15px] leading-tight">My Planner</div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>
            Today's topics, daily habits and your 100-day challenge.
          </div>
        </div>
        <span className="text-sm font-semibold shrink-0" style={{ color: 'var(--accent)' }}>Open →</span>
      </Link>

      <TelegramBanner />

      {/* ── Saved Exams ──────────────────────────────────────────── */}
      {pinnedExams.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="var(--accent)">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
              </svg>
              <h2 className="font-bold text-base">Saved Exams</h2>
            </div>
            <Link to="/exams" className="text-sm font-medium" style={{ color: 'var(--accent)' }}>
              View all →
            </Link>
          </div>
          <div className="space-y-3">
            {pinnedExams.map(e => (
              <ExamCard key={e.id} exam={e}
                saved={true} onSave={pinExam}
                onRequestRemove={setRemoveTarget}
                savedCount={pinnedExams.length}
              />
            ))}
          </div>
        </div>
      )}

      {pinnedExams.length === 0 && (
        <div className="rounded-2xl p-5 text-center" style={{ border: '1.5px dashed var(--border-strong)' }}>
          <div className="mx-auto mb-3 flex items-center justify-center"
            style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--accent-soft)' }}>
            <BookmarkIcon saved={false} />
          </div>
          <p className="text-[15px] font-semibold mb-1">No exams saved yet</p>
          <p className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
            Bookmark upcoming exams to track their countdowns here.
          </p>
          <Link to="/exams" className="text-sm font-medium" style={{ color: 'var(--accent)' }}>
            Browse upcoming exams
          </Link>
        </div>
      )}

      {/* Policy links (required by our payment partner on the website) */}
      <div className="text-xs text-center flex flex-wrap justify-center gap-x-3 gap-y-1 mt-8" style={{ color: 'var(--text2)' }}>
        {policyLinks().map(([t, h]) => (
          <a key={h} href={h} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text2)' }}>{t}</a>
        ))}
      </div>

      <RemoveDialog
        exam={removeExamData}
        onConfirm={() => handleUnpin(removeTarget)}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  )
}
