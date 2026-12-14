import { useState } from 'react'
import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '../firebase/config'

const REASONS = [
  'Wrong answer',
  'Mistake in question',
  'Mistake in options',
  'Explanation is wrong',
  'Text is garbled / missing',
  'Something else',
]

/* Reports go to the Firestore "questionReports" collection (Firebase Console
 * → Firestore → questionReports). If the security rules don't allow that
 * collection yet, the report is written to "errorLogs" instead (context
 * "question-report"), which clients can already write to. */
async function sendReport(data) {
  const base = {
    ...data,
    userId: auth.currentUser ? auth.currentUser.uid : null,
    url: typeof window !== 'undefined' ? window.location.href : null,
    timestamp: serverTimestamp(),
  }
  try {
    await addDoc(collection(db, 'questionReports'), base)
  } catch {
    await addDoc(collection(db, 'errorLogs'), {
      ...base,
      context: 'question-report',
      message: `Question report: ${data.questionId} — ${data.reason}`,
    })
  }
}

export default function ReportQuestionButton({ question }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [state, setState] = useState('idle') // idle | sending | sent | failed

  function close() {
    setOpen(false)
    setReason('')
    setNote('')
    setState('idle')
  }

  async function submit() {
    if (!reason || state === 'sending') return
    setState('sending')
    try {
      await sendReport({
        questionId: question.id,
        paperId: question.paperId || null,
        questionNumber: question.questionNumber || null,
        reason,
        note: note.trim().slice(0, 1000),
      })
      setState('sent')
      setTimeout(close, 1400)
    } catch {
      setState('failed')
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        title="Report a mistake in this question" aria-label="Report a mistake in this question"
        className="report-q-btn">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 22V4" /><path d="M4 4h12l-2 4 2 4H4" />
        </svg>
      </button>

      {open && (
        <div role="dialog" aria-modal="true" aria-labelledby="report-q-title"
          onClick={close}
          style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-t-2xl p-5"
            style={{ background: 'var(--modal-bg, var(--card))', border: '1px solid var(--border)', color: 'var(--text)', marginBottom: 0 }}>
            {state === 'sent' ? (
              <p className="text-center py-6 font-semibold" style={{ color: 'var(--accent-green, #22c55e)' }}>
                ✓ Thanks! We'll check this question.
              </p>
            ) : (
              <>
                <h2 id="report-q-title" className="font-bold text-base mb-1">Report this question</h2>
                <p className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
                  {question.paperId}{question.questionNumber ? ` · Q${question.questionNumber}` : ''} — what's wrong?
                </p>
                <div className="flex flex-wrap gap-2 mb-3">
                  {REASONS.map(r => {
                    const active = reason === r
                    return (
                      <button key={r} type="button" onClick={() => setReason(r)} aria-pressed={active}
                        className="h-8 px-3 rounded-full text-xs font-semibold"
                        style={{
                          background: active ? 'var(--accent-soft)' : 'transparent',
                          color: active ? 'var(--accent)' : 'var(--text2)',
                          border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                        }}>
                        {r}
                      </button>
                    )
                  })}
                </div>
                <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={1000}
                  placeholder="Add details (optional) — e.g. the correct answer"
                  className="w-full rounded-lg px-3 py-2 text-sm mb-3"
                  style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)', outline: 'none', resize: 'vertical' }} />
                {state === 'failed' && (
                  <p className="text-xs mb-2" style={{ color: '#ef4444' }}>Couldn't send. Check your connection and try again.</p>
                )}
                <div className="flex gap-2">
                  <button type="button" onClick={close} className="btn-ghost flex-1 h-11 rounded-full text-sm font-semibold">Cancel</button>
                  <button type="button" onClick={submit} disabled={!reason || state === 'sending'}
                    className="btn-solid flex-1 h-11 rounded-full text-sm font-semibold" style={{ opacity: reason ? 1 : 0.5 }}>
                    {state === 'sending' ? 'Sending…' : 'Send report'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
