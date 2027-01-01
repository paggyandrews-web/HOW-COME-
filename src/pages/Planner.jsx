import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import SignupGate from '../components/SignupGate'
import Confetti from '../components/Confetti'
import { usePlanner } from '../hooks/usePlanner'
import {
  CHALLENGE_DAYS, DAILY_QUESTIONS, HABITS, MAX_TODOS, REWARDS, TODO_MAX_LENGTH,
  addDays, addTodo, isHabitDone, removeTodo, startChallenge, todosFor, toggleHabit, toggleTodo,
} from '../utils/planner'

const asDate = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d) }
const shortDate = day => asDate(day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

function Tick({ on, round }) {
  return (
    <span aria-hidden="true" className="shrink-0 flex items-center justify-center"
      style={{
        width: 24, height: 24, borderRadius: round ? '50%' : 8,
        background: on ? 'var(--accent)' : 'transparent',
        border: `2px solid ${on ? 'var(--accent)' : 'var(--border-strong)'}`,
        transition: 'background 0.15s ease, border-color 0.15s ease',
      }}>
      {on && (
        <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
          <path d="M2 6.5L5 9.5L11 3.5" stroke="var(--accent-text)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  )
}

const rowStyle = {
  width: '100%', minHeight: 48, textAlign: 'left', background: 'none', border: 'none',
  color: 'var(--text)', cursor: 'pointer', touchAction: 'manipulation', padding: 0,
}

/* ── Today's topics ─────────────────────────────────────────────────── */
function Todos({ planner, today, update }) {
  const [text, setText] = useState('')
  const list = todosFor(planner, today)
  const done = list.filter(t => t.doneOn).length
  const full = list.length >= MAX_TODOS

  function submit(e) {
    e.preventDefault()
    if (!text.trim() || full) return
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    update(p => addTodo(p, text, today, id))
    setText('')
  }

  return (
    <section className="card rounded-2xl p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-bold text-lg">Topics for today</h2>
        {list.length > 0 && (
          <span className="text-sm" style={{ color: 'var(--text2)', fontVariantNumeric: 'tabular-nums' }}>{done} of {list.length} done</span>
        )}
      </div>
      <p className="text-sm mt-1" style={{ color: 'var(--text2)' }}>
        {list.length > 0 && done === list.length
          ? 'ഇന്നത്തെ ദിവസം നിങ്ങൾ ജയിച്ചു!'
          : 'മൂന്ന് കാര്യം മതി. തീരാത്തത് നാളത്തേക്ക് മാറിക്കോളും.'}
      </p>

      <ul className="mt-2">
        {list.map(t => (
          <li key={t.id} className="flex items-center" style={{ borderBottom: '1px solid var(--border)' }}>
            <button type="button" role="checkbox" aria-checked={!!t.doneOn}
              onClick={() => update(p => toggleTodo(p, t.id, today))}
              className="flex items-center gap-3 py-2" style={{ ...rowStyle, flex: 1, minWidth: 0 }}>
              <Tick on={!!t.doneOn} />
              <span className="min-w-0">
                <span className="block text-[15px] leading-snug" style={{
                  overflowWrap: 'anywhere',
                  color: t.doneOn ? 'var(--text2)' : 'var(--text)',
                  textDecoration: t.doneOn ? 'line-through' : 'none',
                }}>{t.text}</span>
                {t.addedOn < today && !t.doneOn && (
                  <span className="block text-xs" style={{ color: 'var(--text2)' }}>From {shortDate(t.addedOn)}</span>
                )}
              </span>
            </button>
            <button type="button" aria-label={`Remove ${t.text}`} onClick={() => update(p => removeTodo(p, t.id))}
              className="shrink-0 flex items-center justify-center"
              style={{ width: 44, height: 44, marginRight: -10, background: 'none', border: 'none', color: 'var(--text2)', cursor: 'pointer' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </li>
        ))}
      </ul>

      {full ? (
        <p className="text-sm mt-3" style={{ color: 'var(--text2)' }}>That is {MAX_TODOS} topics. Finish one before adding more.</p>
      ) : (
        <form onSubmit={submit} className="flex gap-2 mt-3">
          <input value={text} onChange={e => setText(e.target.value)} maxLength={TODO_MAX_LENGTH}
            aria-label="Add a topic" placeholder="Add a topic, e.g. Question tags"
            className="flex-1 min-w-0 rounded-xl px-3 h-11"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--text)', fontSize: 16 }} />
          <button type="submit" disabled={!text.trim()} className="btn-solid px-4 h-11 rounded-xl font-semibold text-sm shrink-0"
            style={{ opacity: text.trim() ? 1 : 0.5 }}>Add</button>
        </form>
      )}
    </section>
  )
}

/* ── Habits ─────────────────────────────────────────────────────────── */
function Habits({ planner, activity, today, update }) {
  const [back, setBack] = useState(0) // 0 = today, 1 = yesterday
  const day = addDays(today, -back)
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))

  return (
    <section className="card rounded-2xl p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-lg">Habits</h2>
        <div role="group" aria-label="Day" className="flex rounded-full p-0.5" style={{ background: 'var(--bg2)', border: '1px solid var(--border)' }}>
          {['Today', 'Yesterday'].map((label, i) => (
            <button key={label} type="button" aria-pressed={back === i} onClick={() => setBack(i)}
              className="px-3 h-9 rounded-full text-sm font-semibold"
              style={{ border: 'none', cursor: 'pointer', background: back === i ? 'var(--accent)' : 'transparent', color: back === i ? 'var(--accent-text)' : 'var(--text2)' }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <ul className="mt-2">
        {HABITS.map(h => {
          const on = isHabitDone(planner, activity, h, day)
          const count = activity[day]?.questions || 0
          const note = !h.auto ? null
            : on ? 'Ticked from your practice'
            : back ? 'Not done'
            : h.id === 'questions' ? `${count} of ${DAILY_QUESTIONS} done. Tap to practise` : 'Tap to take one'
          const inner = (
            <>
              <Tick on={on} round />
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] leading-snug">{h.label}</span>
                {note && <span className="block text-xs" style={{ color: 'var(--text2)' }}>{note}</span>}
              </span>
              <span className="flex gap-1 shrink-0" aria-hidden="true">
                {week.map(d => (
                  <span key={d} style={{
                    width: 8, height: 8, borderRadius: '50%',
                    background: isHabitDone(planner, activity, h, d) ? 'var(--accent)' : 'var(--border-strong)',
                    opacity: isHabitDone(planner, activity, h, d) ? 1 : 0.55,
                  }} />
                ))}
              </span>
            </>
          )
          return (
            <li key={h.id} style={{ borderBottom: '1px solid var(--border)' }}>
              {!h.auto ? (
                <button type="button" role="checkbox" aria-checked={on} onClick={() => update(p => toggleHabit(p, h.id, day))}
                  className="flex items-center gap-3 py-2" style={rowStyle}>{inner}</button>
              ) : on || back ? (
                <div className="flex items-center gap-3 py-2" style={{ minHeight: 48 }}>{inner}</div>
              ) : (
                <Link to={h.to} className="flex items-center gap-3 py-2" style={{ minHeight: 48, color: 'var(--text)', textDecoration: 'none' }}>{inner}</Link>
              )}
            </li>
          )
        })}
      </ul>
      <p className="text-xs mt-3" style={{ color: 'var(--text2)' }}>Dots show the last 7 days. The last dot is today.</p>
    </section>
  )
}

/* ── 100-day challenge ──────────────────────────────────────────────── */
function Challenge({ planner, today, update }) {
  const count = planner.days.length
  const finished = count >= CHALLENGE_DAYS
  const nextReward = Object.keys(REWARDS).map(Number).find(n => n > count)

  return (
    <section className="card rounded-2xl p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-bold text-lg">100-day challenge</h2>
        {planner.start && (
          <span className="text-sm" style={{ color: 'var(--text2)', fontVariantNumeric: 'tabular-nums' }}>{count} of {CHALLENGE_DAYS}</span>
        )}
      </div>

      {!planner.start ? (
        <>
          <p className="text-sm mt-1" style={{ color: 'var(--text2)' }}>
            പഠിക്കുന്ന ഓരോ ദിവസവും ഒരു പെട്ടി നിറയും. ഒരു ദിവസം വിട്ടുപോയാലും സാരമില്ല, അടുത്ത ദിവസം തുടരാം.
          </p>
          <button type="button" onClick={() => update(p => startChallenge(p, today))}
            className="btn-solid w-full h-11 rounded-full font-semibold text-[15px] mt-4">Start my 100 days</button>
        </>
      ) : (
        <>
          <p className="text-sm mt-1" style={{ color: 'var(--text2)' }}>
            {finished ? `100 ദിവസം! ${REWARDS[100]}`
              : planner.days.includes(today) ? 'ഇന്നത്തെ പെട്ടി നിറഞ്ഞു.'
              : 'ഒരു ക്വിസ് ചെയ്താലോ ഒരു വിഷയം തീർത്താലോ ഇന്നത്തെ പെട്ടി നിറയും.'}
          </p>
          <div role="img" aria-label={`${count} of ${CHALLENGE_DAYS} study days done`}
            className="grid mt-3" style={{ gridTemplateColumns: 'repeat(10, 1fr)', gap: 5 }}>
            {Array.from({ length: CHALLENGE_DAYS }, (_, i) => {
              const n = i + 1, on = n <= count, gift = REWARDS[n]
              return (
                <span key={n} className="flex items-center justify-center rounded-md"
                  style={{
                    aspectRatio: '1', fontSize: 11, fontWeight: 600, fontVariantNumeric: 'tabular-nums',
                    background: on ? 'var(--accent)' : gift ? 'var(--accent-soft)' : 'var(--bg2)',
                    color: on ? 'var(--accent-text)' : gift ? 'var(--accent)' : 'var(--text2)',
                    border: `1px solid ${on || gift ? 'var(--accent)' : 'var(--border)'}`,
                  }}>{n}</span>
              )
            })}
          </div>
          {nextReward && (
            <p className="text-sm mt-3"><strong style={{ color: 'var(--accent)' }}>Day {nextReward}:</strong> {REWARDS[nextReward]}</p>
          )}
          {finished && (
            <button type="button" onClick={() => update(p => startChallenge(p, today))}
              className="btn-ghost w-full h-11 rounded-full font-semibold text-[15px] mt-4">Start another 100 days</button>
          )}
        </>
      )}
    </section>
  )
}

/* ══ My Planner ═════════════════════════════════════════════════════ */
export default function Planner() {
  const { user } = useAuth()
  const { status, planner, activity, today, milestone, clearMilestone, saveFailed, update, retry } = usePlanner()

  if (!user) {
    return <SignupGate title="Sign up to use My Planner" subtitle="Your topics, habits and 100-day chart are saved to your account." />
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-5 space-y-3.5">
      <div>
        <h1 className="font-bold text-xl">My Planner</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text2)' }}>
          {asDate(today).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>

      {saveFailed && (
        <p role="alert" className="text-sm rounded-xl p-3" style={{ border: '1px solid var(--bad)' }}>
          Saved on this phone only. We could not reach your account, so please check your internet.
        </p>
      )}

      {status === 'loading' && [150, 330, 200].map(h => <div key={h} className="skeleton" style={{ height: h, borderRadius: 16 }} />)}

      {status === 'error' && (
        <div className="card rounded-2xl p-5 text-center">
          <p className="text-[15px] font-semibold mb-3">Could not open your planner. Please check your internet.</p>
          <button type="button" onClick={retry} className="btn-solid px-5 h-11 rounded-full font-semibold text-sm">Try again</button>
        </div>
      )}

      {status === 'ready' && planner && (
        <>
          <Todos planner={planner} today={today} update={update} />
          <Habits planner={planner} activity={activity} today={today} update={update} />
          <Challenge planner={planner} today={today} update={update} />
        </>
      )}

      <Confetti active={milestone > 0} tier="big" />
      {milestone > 0 && (
        <div role="dialog" aria-modal="true" aria-label={`Day ${milestone} reached`} onClick={clearMilestone}
          className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.55)', margin: 0 }}>
          <div className="card rounded-2xl p-6 w-full max-w-sm mx-4 text-center" onClick={e => e.stopPropagation()}>
            <div className="display text-3xl" style={{ color: 'var(--accent)' }}>Day {milestone}!</div>
            <p className="text-[15px] mt-2 mb-5">{REWARDS[milestone]}</p>
            <button type="button" autoFocus onClick={clearMilestone} className="btn-solid w-full h-11 rounded-full font-semibold text-[15px]">Continue</button>
          </div>
        </div>
      )}
    </div>
  )
}
