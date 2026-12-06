import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { policyLinks } from '../utils/policyLinks'
import { useResults } from '../hooks/useResults'
import { useTheme, themes } from '../contexts/ThemeContext'
import { isVibrationEnabled, setVibrationEnabled, tap } from '../utils/haptics'
import { isSoundEnabled, setSoundEnabled, playChime } from '../utils/sound'
import { enablePushNotifications, getNotificationPermission, isPushSupported, isAndroidPush } from '../utils/notifications'
import { FULL100_LANG_OPTIONS, getFull100LangPref, setFull100LangPref } from '../utils/full100Lang'
import { CELEBRATION_OPTIONS, getCelebrationPref, setCelebrationPref } from '../utils/celebration'
import Confetti from '../components/Confetti'
import {
  REVISION_GAP_OPTIONS, DEFAULT_REVISION_GAPS,
  getRevisionGapsPref, setRevisionGapsPref, cumulativeRevisionDays, activeRevisionStages,
  isRevisionScheduleEnabled, setRevisionScheduleEnabled,
} from '../utils/revisionSchedule'

/* ── Reusable toggle row ───────────────────────────────────────────── */
function ToggleRow({ label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3"
      style={{ borderBottom: '1px solid var(--border)' }}>
      <div>
        <div className="text-sm font-medium">{label}</div>
        {description && (
          <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>{description}</div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        data-on={checked}
        onClick={() => onChange(!checked)}
        className="toggle-switch">
        <span className="toggle-switch-thumb" />
      </button>
    </div>
  )
}

/* ── Delete Account modal ─────────────────────────────────────────── */
function DeleteAccountModal({ onClose }) {
  const { deleteAccount, reauthenticate } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState('confirm') // confirm | password | deleting
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function handleConfirmDelete() {
    setError('')
    setStep('deleting')
    try {
      await deleteAccount()
      navigate('/')
    } catch (err) {
      if (err.code === 'auth/requires-recent-login') {
        setStep('password')
      } else {
        setError('Something went wrong. Please try again.')
        setStep('confirm')
      }
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault()
    setError('')
    setStep('deleting')
    try {
      await reauthenticate(password)
      await deleteAccount()
      navigate('/')
    } catch (err) {
      setError('Incorrect password. Please try again.')
      setStep('password')
    }
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
        zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full"
        style={{
          background: 'var(--modal-bg)', maxWidth: 420, borderRadius: 18,
          border: '1px solid #dc2626', overflow: 'hidden',
        }}
      >
        <div className="px-5 py-4" style={{ borderBottom: '1px solid rgba(220,38,38,0.25)' }}>
          <h2 className="font-bold text-base" style={{ color: '#dc2626' }}>Delete Account</h2>
        </div>

        <div className="px-5 py-4">
          {step === 'confirm' && (
            <>
              <p className="text-sm mb-4" style={{ color: 'var(--nav-text)' }}>
                This permanently deletes your account, profile, saved questions, quiz history, and streak.
                This cannot be undone.
              </p>
              {error && <p className="text-xs mb-3" style={{ color: '#dc2626' }}>{error}</p>}
              <div className="flex gap-2">
                <button onClick={onClose}
                  className="flex-1 py-2.5 rounded-lg text-sm font-medium"
                  style={{ background: 'var(--input-bg)', color: 'var(--nav-text)', border: '1px solid var(--input-border)' }}>
                  Cancel
                </button>
                <button onClick={handleConfirmDelete}
                  className="flex-1 py-2.5 rounded-lg text-sm font-bold"
                  style={{ background: '#dc2626', color: '#ffffff' }}>
                  Delete Forever
                </button>
              </div>
            </>
          )}

          {step === 'password' && (
            <form onSubmit={handlePasswordSubmit}>
              <p className="text-sm mb-3" style={{ color: 'var(--nav-text)' }}>
                For your security, please re-enter your password to confirm deletion.
              </p>
              <input type="password" required autoFocus value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-lg px-3 py-2.5 text-sm mb-3"
                style={{ background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--nav-text)', outline: 'none' }} />
              {error && <p className="text-xs mb-3" style={{ color: '#dc2626' }}>{error}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={onClose}
                  className="flex-1 py-2.5 rounded-lg text-sm font-medium"
                  style={{ background: 'var(--input-bg)', color: 'var(--nav-text)', border: '1px solid var(--input-border)' }}>
                  Cancel
                </button>
                <button type="submit"
                  className="flex-1 py-2.5 rounded-lg text-sm font-bold"
                  style={{ background: '#dc2626', color: '#ffffff' }}>
                  Confirm Delete
                </button>
              </div>
            </form>
          )}

          {step === 'deleting' && (
            <p className="text-sm text-center py-4" style={{ color: 'var(--nav-text)' }}>Deleting your account…</p>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Profile() {
  const { user, profile, logout } = useAuth()
  const { getAllResults, getTopicStats } = useResults()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()
  const [showDeleteModal, setShowDeleteModal] = useState(false)

  const [topicStats, setTopicStats] = useState([])
  const [totalQuizzes, setTotalQuizzes] = useState(0)
  const [totalAnswered, setTotalAnswered] = useState(0)
  const [totalCorrect, setTotalCorrect] = useState(0)
  const [loading, setLoading] = useState(true)

  // Settings — read from localStorage once on mount (haptics.js/sound.js are
  // the source of truth so every other page's tap()/playChime() calls stay
  // in sync with what's toggled here).
  const [vibration, setVibration] = useState(true)
  const [sound, setSound] = useState(true)
  const [full100Lang, setFull100Lang] = useState('both')
  const [celebration, setCelebration] = useState('christmas')
  const [celebrationPreview, setCelebrationPreview] = useState(0)
  const [revisionGaps, setRevisionGaps] = useState(DEFAULT_REVISION_GAPS)
  const [revisionEnabled, setRevisionEnabled] = useState(true)
  useEffect(() => {
    setVibration(isVibrationEnabled())
    setSound(isSoundEnabled())
    setFull100Lang(getFull100LangPref())
    setCelebration(getCelebrationPref())
    setRevisionGaps(getRevisionGapsPref())
    setRevisionEnabled(isRevisionScheduleEnabled())
  }, [])

  // Push notification opt-in state: 'unsupported' | 'default' | 'granted' | 'denied'
  const [pushPermission, setPushPermission] = useState('unsupported')
  const [pushLoading, setPushLoading] = useState(false)
  useEffect(() => {
    isPushSupported().then(supported => {
      setPushPermission(supported ? getNotificationPermission() : 'unsupported')
    })
  }, [])

  async function handleEnablePush() {
    setPushLoading(true)
    const token = await enablePushNotifications(user?.uid)
    setPushPermission(getNotificationPermission())
    setPushLoading(false)
    if (token) tap(15)
  }

  function toggleVibration(next) {
    setVibrationEnabled(next)
    setVibration(next)
    if (next) tap(15) // little confirmation buzz so it's obvious it worked
  }

  function toggleSound(next) {
    setSoundEnabled(next)
    setSound(next)
    if (next) playChime('normal') // little confirmation chime
  }

  // Picking a celebration plays it once as a preview. The counter re-keys
  // the Confetti component so tapping the same option again replays it.
  function chooseCelebration(next) {
    setCelebrationPref(next)
    setCelebration(next)
    setCelebrationPreview(n => n + 1)
  }

  function chooseFull100Lang(next) {
    setFull100LangPref(next)
    setFull100Lang(next)
    tap(15) // same little confirmation buzz as the other setting changes
  }

  function toggleRevisionEnabled(next) {
    setRevisionScheduleEnabled(next)
    setRevisionEnabled(next)
    if (next) tap(15) // little confirmation buzz, same as the other setting changes
  }

  // stageIdx: 0 = 1st revision, 1 = 2nd, 2 = 3rd. Each stage's gap is the
  // number of days after the PREVIOUS stage (or after finishing the paper,
  // for the 1st) — full user control over their own spaced-revision plan.
  function chooseRevisionGap(stageIdx, days) {
    const next = revisionGaps.map((g, i) => (i === stageIdx ? days : g))
    setRevisionGapsPref(next)
    setRevisionGaps(next)
    tap(15) // same little confirmation buzz as the other setting changes
  }

  useEffect(() => {
    async function load() {
      setLoading(true)
      const results = await getAllResults()
      setTotalQuizzes(results.length)
      const answered = results.reduce((s, r) => s + (r.total || 0), 0)
      const correct = results.reduce((s, r) => s + (r.score || 0), 0)
      setTotalAnswered(answered)
      setTotalCorrect(correct)
      setTopicStats(getTopicStats(results))
      setLoading(false)
    }
    load()
  }, [user])

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  const overallPct = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0
  const weakTopics = topicStats.filter(t => t.pct < 60 && t.total >= 2)
  const strongTopics = topicStats.filter(t => t.pct >= 80 && t.total >= 2)

  return (
    <div className="max-w-lg mx-auto px-4 py-8">

      {/* User card */}
      <div className="card rounded-2xl p-5 mb-5">
        {user ? (
          <div className="flex items-center justify-between">
            <div>
              <div className="font-bold text-lg">{profile?.name || user.displayName || 'Student'}</div>
              <div className="text-sm mt-0.5" style={{ color: 'var(--text2)' }}>{profile?.district || user.email}</div>
            </div>
            <button onClick={handleLogout}
              className="text-sm px-3 py-1.5 rounded-lg"
              style={{ border: '1px solid var(--border)', color: 'var(--text2)' }}>
              Sign out
            </button>
          </div>
        ) : (
          <div>
            <div className="font-bold mb-1">Guest</div>
            <p className="text-sm mb-3" style={{ color: 'var(--text2)' }}>
              Sign up to save your progress across devices permanently.
            </p>
            <Link to="/register"
              className="inline-block px-4 py-2 rounded-lg text-sm font-semibold"
              style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>
              Sign Up →
            </Link>
          </div>
        )}
      </div>

      {/* Settings */}
      <div className="card rounded-2xl p-5 mb-5">
        <h2 className="font-bold mb-1">Settings</h2>
        <p className="text-xs mb-1" style={{ color: 'var(--text2)' }}>
          Personalize how the app feels while you practice.
        </p>

        <ToggleRow
          label="Vibration"
          description="Light haptic tick when you tap an answer."
          checked={vibration}
          onChange={toggleVibration}
        />
        <ToggleRow
          label="Sound effects"
          description="Chime on correct answers and streak milestones."
          checked={sound}
          onChange={toggleSound}
        />

        <div className="py-3" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="text-sm font-medium mb-0.5">Correct-answer celebration</div>
          <div className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
            What pops up when you get an answer right. Tap one to preview it.
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CELEBRATION_OPTIONS.map(o => (
              <button key={o.id} onClick={() => chooseCelebration(o.id)} title={o.title}
                className="py-2 rounded-lg text-sm font-medium"
                style={{
                  background: celebration === o.id ? 'var(--accent)' : 'var(--bg2)',
                  color: celebration === o.id ? 'var(--accent-text)' : 'var(--text)',
                  border: '1px solid ' + (celebration === o.id ? 'var(--accent)' : 'var(--border)'),
                }}>
                {o.label}
              </button>
            ))}
          </div>
          {celebrationPreview > 0 && (
            <Confetti key={celebrationPreview} active variant="answer" />
          )}
        </div>

        {pushPermission !== 'unsupported' && (
          <div className="flex items-center justify-between gap-3 py-3"
            style={{ borderBottom: '1px solid var(--border)' }}>
            <div>
              <div className="text-sm font-medium">Reminders</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>
                {pushPermission === 'granted'
                  ? 'Notifications are on — you’ll get pinged for new papers and daily practice.'
                  : pushPermission === 'denied'
                  ? (isAndroidPush()
                    ? 'Turned off for this app. Phone Settings → Apps → HOW COME? → Notifications to turn it back on.'
                    : 'Blocked in your browser settings. Enable notifications for this site to turn it back on.')
                  : 'Get a nudge for new papers and daily practice, even when the app is closed.'}
              </div>
            </div>
            {pushPermission === 'granted' ? (
              <span className="text-sm shrink-0" style={{ color: 'var(--accent)' }}>✓ On</span>
            ) : pushPermission === 'denied' ? (
              <span className="text-xs shrink-0" style={{ color: 'var(--text2)' }}>Blocked</span>
            ) : (
              <button onClick={handleEnablePush} disabled={pushLoading}
                className="text-sm px-3 py-1.5 rounded-lg font-medium shrink-0"
                style={{ background: 'var(--accent)', color: 'var(--accent-text)', opacity: pushLoading ? 0.6 : 1 }}>
                {pushLoading ? 'Enabling…' : 'Enable'}
              </button>
            )}
          </div>
        )}

        <div className="pt-3">
          <div className="text-sm font-medium mb-2">Theme</div>
          <div className="flex flex-wrap gap-2">
            {themes.map(t => (
              <button key={t.id} onClick={() => setTheme(t.id)}
                className="py-2 px-2 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5"
                style={{
                  flex: '1 1 calc(33.333% - 0.5rem)',
                  background: theme === t.id ? 'var(--accent)' : 'var(--bg2)',
                  color: theme === t.id ? 'var(--accent-text)' : 'var(--text)',
                  border: '1px solid ' + (theme === t.id ? 'var(--accent)' : 'var(--border)'),
                }}>
                <span>{t.label}</span> {t.title}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 mt-3" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="text-sm font-medium mb-0.5">Full 100 language</div>
          <div className="text-xs mb-2" style={{ color: 'var(--text2)' }}>
            Which language(s) show up per paper on the Full 100 list.
          </div>
          <div className="flex gap-2">
            {FULL100_LANG_OPTIONS.map(o => (
              <button key={o.id} onClick={() => chooseFull100Lang(o.id)} title={o.title}
                className="flex-1 py-2 rounded-lg text-sm font-medium"
                style={{
                  background: full100Lang === o.id ? 'var(--accent)' : 'var(--bg2)',
                  color: full100Lang === o.id ? 'var(--accent-text)' : 'var(--text)',
                  border: '1px solid ' + (full100Lang === o.id ? 'var(--accent)' : 'var(--border)'),
                }}>
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 mt-3" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="text-sm font-medium mb-0.5">Revision schedule</div>
          <div className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
            Get flagged "Due for Revision" on papers you've already
            completed, on your own schedule. Turn it off if you'd rather not
            be reminded at all — or set any stage below to "Off" if you only
            want 1 or 2 revisions instead of the full 3.
          </div>
          <ToggleRow
            label="Revision reminders"
            description={revisionEnabled ? 'On — see your schedule below' : 'Off — papers never get flagged for revision'}
            checked={revisionEnabled}
            onChange={toggleRevisionEnabled}
          />
          {revisionEnabled && (
          <div className="rounded-xl overflow-hidden mt-3" style={{ border: '1px solid var(--border)' }}>
            <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg2)' }}>
                  <th className="text-left font-medium px-3 py-2">Revision</th>
                  <th className="text-left font-medium px-3 py-2">When to do it</th>
                  <th className="text-left font-medium px-3 py-2">Gap from previous</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const active = activeRevisionStages(revisionGaps)
                  const cumulativeDays = cumulativeRevisionDays(revisionGaps)
                  return ['1st', '2nd', '3rd'].map((label, i) => {
                    const reachable = i < active
                    const whenToDoIt = !reachable
                      ? 'Off'
                      : i === 0 && revisionGaps[0] === 1
                        ? `Tomorrow (Day ${cumulativeDays[i]})`
                        : `Day ${cumulativeDays[i]}`
                    return (
                      <tr key={label} style={i > 0 ? { borderTop: '1px solid var(--border)' } : undefined}>
                        <td className="px-3 py-2.5 font-medium" style={{ opacity: reachable ? 1 : 0.5 }}>{label}</td>
                        <td className="px-3 py-2.5" style={{ color: 'var(--text2)', opacity: reachable ? 1 : 0.5 }}>{whenToDoIt}</td>
                        <td className="px-3 py-2.5">
                          <select
                            value={revisionGaps[i]}
                            onChange={e => chooseRevisionGap(i, Number(e.target.value))}
                            className="text-sm px-2 py-1.5 rounded-lg"
                            style={{ background: 'var(--bg2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
                            {REVISION_GAP_OPTIONS.map(o => (
                              <option key={o.id} value={o.id}>{o.label}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    )
                  })
                })()}
              </tbody>
            </table>
          </div>
          )}
        </div>
      </div>

      {/* Overall stats */}
      {totalAnswered > 0 && (
        <div className="grid grid-cols-3 gap-3 mb-5">
          {[
            { label: 'Quizzes', value: totalQuizzes },
            { label: 'Answered', value: totalAnswered },
            { label: 'Accuracy', value: `${overallPct}%` },
          ].map(({ label, value }) => (
            <div key={label} className="card rounded-xl p-3 text-center">
              <div className="text-xl font-bold" style={{ color: 'var(--accent)' }}>{value}</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Topic accuracy */}
      {loading ? (
        <div className="card rounded-2xl p-5">
          <div className="skeleton h-4 w-32 mb-4 rounded" />
          {[1,2,3,4].map(i => (
            <div key={i} className="mb-3">
              <div className="skeleton h-3 w-full mb-1 rounded" />
              <div className="skeleton h-1.5 w-full rounded" />
            </div>
          ))}
        </div>
      ) : topicStats.length === 0 ? (
        <div className="card rounded-2xl p-6 text-center">
          <div className="text-3xl mb-3">📊</div>
          <p className="font-semibold mb-1">No data yet</p>
          <p className="text-sm mb-4" style={{ color: 'var(--text2)' }}>
            Complete a quiz to see your topic accuracy here.
          </p>
          <Link to="/quiz"
            className="inline-block px-5 py-2 rounded-lg text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>
            Start a Quiz →
          </Link>
        </div>
      ) : (
        <div className="card rounded-2xl p-5 mb-5">
          <h2 className="font-bold mb-4">Topic Accuracy</h2>

          {weakTopics.length > 0 && (
            <div className="mb-3 p-3 rounded-xl text-xs font-medium"
              style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#ef4444' }}>
              🔴 Needs work: {weakTopics.slice(0, 3).map(t => t.topic).join(', ')}
            </div>
          )}

          {strongTopics.length > 0 && (
            <div className="mb-4 p-3 rounded-xl text-xs font-medium"
              style={{ background: 'rgba(22,163,74,0.1)', border: '1px solid rgba(22,163,74,0.2)', color: '#16a34a' }}>
              🟢 Strong: {strongTopics.slice(0, 3).map(t => t.topic).join(', ')}
            </div>
          )}

          <div className="space-y-3">
            {topicStats.map(({ topic, correct, total, pct }) => (
              <div key={topic}>
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="truncate pr-2" style={{ color: 'var(--text)' }}>{topic}</span>
                  <span className="shrink-0 font-semibold"
                    style={{ color: pct >= 80 ? '#16a34a' : pct >= 50 ? '#f59e0b' : '#ef4444' }}>
                    {correct}/{total} · {pct}%
                  </span>
                </div>
                <div className="w-full rounded-full h-2" style={{ background: 'var(--bg2)' }}>
                  <div className="h-2 rounded-full"
                    style={{
                      width: `${pct}%`,
                      background: pct >= 80 ? '#16a34a' : pct >= 50 ? '#f59e0b' : '#ef4444',
                      transition: 'width 0.5s ease'
                    }} />
                </div>
              </div>
            ))}
          </div>

          <p className="text-xs mt-4" style={{ color: 'var(--text2)' }}>
            Based on {totalAnswered} questions across {totalQuizzes} quizzes.
            {!user && ' Sign up to keep this data permanently.'}
          </p>
        </div>
      )}

      {/* Practice weak topics shortcut */}
      {weakTopics.length > 0 && (
        <Link to={`/quiz?topic=${encodeURIComponent(weakTopics[0].topic)}&mode=practice`}
          className="block card rounded-2xl p-4 text-center mb-3"
          style={{ border: '1px solid var(--accent)' }}>
          <p className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
            Practice your weakest topic →
          </p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>{weakTopics[0].topic}</p>
        </Link>
      )}

      {/* Saved questions shortcut */}
      <Link to="/bookmarks"
        className="flex items-center justify-between card rounded-2xl p-4 mb-3">
        <span className="text-sm font-semibold">🔖 Saved Questions</span>
        <span style={{ color: 'var(--text2)' }}>→</span>
      </Link>

      {/* Purchases shortcut */}
      {user && (
        <Link to="/purchases"
          className="flex items-center justify-between card rounded-2xl p-4 mb-3">
          <span className="text-sm font-semibold">📥 My Purchases</span>
          <span style={{ color: 'var(--text2)' }}>→</span>
        </Link>
      )}

      {/* Legal links */}
      <div className="text-xs text-center mb-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1" style={{ color: 'var(--text2)' }}>
        {policyLinks().map(([t, h]) => (
          <a key={h} href={h} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text2)' }}>{t}</a>
        ))}
      </div>

      {/* Disclaimer + official source, required for apps that surface government (KPSC) info */}
      <p className="text-xs text-center mb-5 px-2" style={{ color: 'var(--text2)' }}>
        HOW COME? is an independent, unofficial exam-prep app. It is not affiliated with, endorsed by,
        or connected to the Kerala Public Service Commission (KPSC) or the Government of Kerala.
        Official notifications: <a href="https://www.keralapsc.gov.in" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text2)', textDecoration: 'underline' }}>keralapsc.gov.in</a>
      </p>

      {/* Delete account */}
      {user && (
        <button onClick={() => setShowDeleteModal(true)}
          className="w-full text-center py-2.5 text-xs font-medium"
          style={{ color: '#dc2626', background: 'none', border: 'none' }}>
          Delete Account
        </button>
      )}

      {showDeleteModal && <DeleteAccountModal onClose={() => setShowDeleteModal(false)} />}
    </div>
  )
}
