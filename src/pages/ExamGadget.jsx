import { useEffect, useRef, useState } from 'react'
import { playChime, unlockAudio } from '../utils/sound'
import { tap } from '../utils/haptics'

/* Exam Gadget (/gadget): two small tools for practising with a paper question booklet.
 *   Pace clock       counts the exam down and says which question you should be on now
 *   Marks calculator PSC marking: +1 right, −1/3 wrong
 * The running clock is kept in localStorage so a refresh or a locked phone doesn't lose it. */

const STORE = 'cs-pace-clock'
const NEGATIVE_MARK = 1 / 3
const LENGTHS = [75, 90, 120]
const TOTAL_Q = 100
const OWN_MIN = 10, OWN_MAX = 300

// Minutes kept at the end to check the OMR sheet: 10, or less when the chosen time is under an hour
const reviewMin = minutes => Math.min(10, Math.floor(minutes / 6))

// own: the "My time" option is chosen; ownMinutes: the time last set there
const FRESH = { minutes: 90, endsAt: null, leftMs: 90 * 60000, at: 1, own: false, ownMinutes: 60 }

function readClock() {
  try {
    const c = JSON.parse(localStorage.getItem(STORE))
    const ok = c && Number.isInteger(c.minutes) && c.minutes >= OWN_MIN && c.minutes <= OWN_MAX && c.leftMs >= 0 && c.at >= 1
    if (ok) {
      const clock = { ...FRESH, ...c }
      // Time ran out while the app was closed: show it as finished, with Reset
      if (clock.endsAt != null && clock.endsAt <= Date.now()) return { ...clock, endsAt: null, leftMs: 0 }
      // Already finished last time: start again with the full time
      if (clock.endsAt == null && clock.leftMs === 0) return { ...clock, leftMs: clock.minutes * 60000, at: 1 }
      return clock
    }
  } catch { /* private mode or damaged entry */ }
  return FRESH
}

const mmss = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600)
  const pad = n => String(n).padStart(2, '0')
  return `${h ? h + ':' : ''}${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}

function Pill({ active, onClick, children, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-pressed={active}
      className="h-9 px-3.5 rounded-full text-sm font-semibold"
      style={{
        background: active ? 'var(--accent-soft)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--text2)',
        border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
        opacity: disabled && !active ? 0.45 : 1,
      }}>
      {children}
    </button>
  )
}

function StepButton({ label, onClick, disabled, children }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label}
      className="rounded-full text-xl font-bold shrink-0"
      style={{ width: 44, height: 44, background: 'var(--bg2)', border: '1px solid var(--border)', color: 'var(--text)', opacity: disabled ? 0.4 : 1, touchAction: 'manipulation' }}>
      {children}
    </button>
  )
}

/** Minutes box for "My time". Typing is free; the value is corrected to the allowed range on leaving the box. */
function OwnTime({ minutes, onChange }) {
  const [text, setText] = useState(String(minutes))
  useEffect(() => { setText(String(minutes)) }, [minutes])
  const clamp = n => Math.min(OWN_MAX, Math.max(OWN_MIN, n))
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2">
        <StepButton label="5 minutes less" onClick={() => onChange(clamp(minutes - 5))} disabled={minutes <= OWN_MIN}>−</StepButton>
        <input type="text" inputMode="numeric" aria-label="My time in minutes" value={text}
          onChange={e => {
            const t = e.target.value.replace(/\D/g, '').slice(0, 3)
            setText(t)
            const n = parseInt(t, 10)
            if (n >= OWN_MIN && n <= OWN_MAX) onChange(n)
          }}
          onBlur={() => { const n = clamp(parseInt(text, 10) || minutes); setText(String(n)); if (n !== minutes) onChange(n) }}
          onFocus={e => e.target.select()}
          className="text-center text-lg font-bold rounded-xl"
          style={{ width: 72, height: 44, background: 'var(--bg2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
        <StepButton label="5 minutes more" onClick={() => onChange(clamp(minutes + 5))} disabled={minutes >= OWN_MAX}>+</StepButton>
        <span className="text-sm" style={{ color: 'var(--text2)' }}>minutes</span>
      </div>
      <p className="text-xs mt-1.5" style={{ color: 'var(--text2)' }}>Any time from {OWN_MIN} to {OWN_MAX} minutes.</p>
    </div>
  )
}

function PaceClock() {
  const [clock, setClock] = useState(readClock)
  const [now, setNow] = useState(Date.now)
  const running = clock.endsAt != null
  const left = running ? Math.max(0, clock.endsAt - now) : clock.leftMs
  const total = clock.minutes * 60000
  const used = total - left
  const over = left <= 0
  const started = running || clock.leftMs < total
  const review = reviewMin(clock.minutes)

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(clock)) } catch { /* private mode */ }
  }, [clock])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [running])

  // Keep the phone screen on while the clock runs, where the browser allows it
  useEffect(() => {
    if (!running || !navigator.wakeLock) return
    let lock = null, off = false
    const ask = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then(l => { if (off) l.release(); else lock = l }).catch(() => {})
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => { off = true; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => {}) }
  }, [running])

  // Chime when 30 and 10 minutes are left (sooner to the end for short times), and at the end
  const lastLeft = useRef(left)
  useEffect(() => {
    const before = lastLeft.current
    lastLeft.current = left
    if (!running) return
    if (before > 0 && left <= 0) {
      playChime('big'); tap(200)
      setClock(c => ({ ...c, endsAt: null, leftMs: 0 }))
    } else if ([review * 3, review].some(m => before > m * 60000 && left <= m * 60000)) { playChime('fire'); tap(80) }
  }, [left, running, review])

  // Even pace that finishes every question with the review minutes left to check the OMR sheet
  const paceMs = total - review * 60000
  const due = Math.min(TOTAL_Q, Math.floor((used / paceMs) * TOTAL_Q) + 1)
  const diff = clock.at - due
  const reviewing = used >= paceMs

  function start() {
    unlockAudio(); tap(20); playChime('select')
    setNow(Date.now())
    setClock(c => ({ ...c, endsAt: Date.now() + c.leftMs }))
  }
  function pause() { tap(20); setClock(c => ({ ...c, endsAt: null, leftMs: Math.max(0, c.endsAt - Date.now()) })) }
  function reset(minutes = clock.minutes, own = clock.own) {
    setClock(c => ({ minutes, endsAt: null, leftMs: minutes * 60000, at: 1, own, ownMinutes: own ? minutes : c.ownMinutes }))
  }
  function move(n) {
    tap(10)
    setClock(c => ({ ...c, at: Math.min(TOTAL_Q, Math.max(1, c.at + n)) }))
  }

  const R = 92, C = 2 * Math.PI * R
  const color = left <= review * 60000 ? 'var(--bad)' : left <= review * 3 * 60000 ? '#f59e0b' : 'var(--accent)'
  const status = !started ? null
    : over ? "Time's up. Pen down!"
    : reviewing ? `Last ${review} ${review === 1 ? 'minute' : 'minutes'}: check your OMR sheet.`
    : diff <= -3 ? `${-diff} questions behind. Skip the hard one and move on.`
    : diff >= 3 ? `${diff} questions ahead. Good pace!`
    : 'Right on time.'

  return (
    <section className="card rounded-2xl p-5" aria-labelledby="pace-heading">
      <h2 id="pace-heading" className="font-bold text-lg">Pace clock</h2>
      <p className="text-sm mt-1" style={{ color: 'var(--text2)' }}>
        For practice with a printed question paper: 100 questions, finishing {review} {review === 1 ? 'minute' : 'minutes'} early.
      </p>
      <div className="flex gap-2 mt-3 flex-wrap">
        {LENGTHS.map(m => <Pill key={m} active={!clock.own && clock.minutes === m} disabled={started && !over} onClick={() => reset(m, false)}>{m} min</Pill>)}
        <Pill active={clock.own} disabled={started && !over} onClick={() => reset(clock.ownMinutes, true)}>My time</Pill>
      </div>
      {clock.own && !started && <OwnTime minutes={clock.minutes} onChange={m => reset(m, true)} />}

      <div className="mx-auto mt-5" style={{ position: 'relative', width: 212, height: 212 }}>
        <svg width="212" height="212" viewBox="0 0 212 212" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
          <circle cx="106" cy="106" r={R} fill="none" stroke="var(--bg2)" strokeWidth="12" />
          {left > 0 && <circle cx="106" cy="106" r={R} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - left / total)} style={{ transition: 'stroke-dashoffset 0.5s linear, stroke 0.4s ease' }} />}
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span className="text-4xl font-bold" role="timer" style={{ fontVariantNumeric: 'tabular-nums' }}>{mmss(left)}</span>
          <span className="text-xs mt-1" style={{ color: 'var(--text2)' }}>time left</span>
        </div>
      </div>

      {started && !over && (
        <div className="mt-5">
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-2xl py-3" style={{ background: 'var(--accent-soft)' }}>
              <div className="text-xs" style={{ color: 'var(--text2)' }}>You should be on</div>
              <div className="text-2xl font-bold" style={{ color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>Q{due}</div>
            </div>
            <div className="rounded-2xl py-3" style={{ background: 'var(--bg2)' }}>
              <div className="text-xs" style={{ color: 'var(--text2)' }}>You are on</div>
              <div className="text-2xl font-bold" style={{ fontVariantNumeric: 'tabular-nums' }}>Q{clock.at}</div>
            </div>
          </div>
          <div className="flex items-center justify-center gap-3 mt-3">
            <StepButton label="Back one question" onClick={() => move(-1)} disabled={clock.at <= 1}>−</StepButton>
            <button onClick={() => move(1)} disabled={clock.at >= TOTAL_Q} className="btn-solid h-11 px-6 rounded-full font-semibold text-[15px]" style={{ touchAction: 'manipulation' }}>
              Next question
            </button>
            <StepButton label="Forward five questions" onClick={() => move(5)} disabled={clock.at >= TOTAL_Q}><span className="text-sm">+5</span></StepButton>
          </div>
        </div>
      )}
      {status && (
        <p className="text-center text-sm font-semibold mt-4" role="status"
          style={{ color: over || (diff <= -3 && !reviewing) ? 'var(--bad)' : 'var(--text)' }}>{status}</p>
      )}

      <div className="flex gap-2.5 mt-5">
        {!over && (running
          ? <button onClick={pause} className="btn-ghost flex-1 h-11 rounded-full font-semibold">Pause</button>
          : <button onClick={start} className="btn-solid flex-1 h-11 rounded-full font-semibold">{started ? 'Continue' : 'Start the clock'}</button>)}
        {started && !running && <button onClick={() => reset()} className="btn-ghost flex-1 h-11 rounded-full font-semibold">Reset</button>}
      </div>
    </section>
  )
}

function CountField({ id, label, value, max, onChange, color }) {
  const set = n => onChange(Math.min(max, Math.max(0, n)))
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <label htmlFor={id} className="text-sm font-semibold" style={{ color }}>{label}</label>
      <div className="flex items-center gap-2">
        <StepButton label={`One less: ${label}`} onClick={() => set(value - 1)} disabled={value <= 0}>−</StepButton>
        <input id={id} type="text" inputMode="numeric" value={value}
          onChange={e => set(parseInt(e.target.value.replace(/\D/g, ''), 10) || 0)}
          onFocus={e => e.target.select()}
          className="text-center text-lg font-bold rounded-xl"
          style={{ width: 64, height: 44, background: 'var(--bg2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
        <StepButton label={`One more: ${label}`} onClick={() => set(value + 1)} disabled={value >= max}>+</StepButton>
      </div>
    </div>
  )
}

function MarksCalculator() {
  const [right, setRight] = useState(0)
  const [wrong, setWrong] = useState(0)
  const lost = wrong * NEGATIVE_MARK
  const marks = Math.max(0, right - lost)
  const blank = TOTAL_Q - right - wrong

  return (
    <section className="card rounded-2xl p-5" aria-labelledby="marks-heading">
      <h2 id="marks-heading" className="font-bold text-lg">Marks calculator</h2>
      <p className="text-sm mt-1" style={{ color: 'var(--text2)' }}>
        PSC marking for 100 questions: +1 for a right answer, −⅓ for a wrong one.
      </p>
      <div className="mt-2">
        <CountField id="g-right" label="Right answers" value={right} max={TOTAL_Q - wrong} onChange={setRight} color="var(--ok)" />
        <CountField id="g-wrong" label="Wrong answers" value={wrong} max={TOTAL_Q - right} onChange={setWrong} color="var(--bad)" />
      </div>
      <div className="flex h-2.5 rounded-full overflow-hidden gap-[2px] mt-2" style={{ background: 'var(--bg2)' }} aria-hidden="true">
        <div style={{ width: right + '%', background: 'var(--ok)', transition: 'width 0.3s ease' }} />
        <div style={{ width: wrong + '%', background: 'var(--bad)', transition: 'width 0.3s ease' }} />
      </div>
      <div className="text-center mt-5" aria-live="polite">
        <div className="text-xs" style={{ color: 'var(--text2)' }}>Your marks</div>
        <div className="text-5xl font-bold mt-1" style={{ color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>{marks.toFixed(2)}</div>
        <div className="text-sm mt-2" style={{ color: 'var(--text2)' }}>
          {lost.toFixed(2)} lost to negative marks · {blank} left blank
        </div>
      </div>
      <p className="text-xs mt-4 rounded-xl px-3 py-2.5 leading-relaxed" style={{ background: 'var(--bg2)', color: 'var(--text2)' }}>
        A blind guess between four options gains nothing on average. If you can rule out even one option, guessing starts to pay.
      </p>
    </section>
  )
}

export default function ExamGadget() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-5 space-y-4">
      <div>
        <h1 className="display" style={{ fontSize: '1.6rem', lineHeight: 1.2 }}>Exam gadget</h1>
        <p className="text-sm mt-1.5" style={{ color: 'var(--text2)' }}>Practise your timing and know your real marks.</p>
      </div>
      <PaceClock />
      <MarksCalculator />
    </div>
  )
}
