import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { sendEmailVerification } from 'firebase/auth'
import { auth } from '../firebase/config'
import { useAuth, JUST_SENT_KEY } from '../contexts/AuthContext'

// Pages an unconfirmed account can still open (sign in / out, help, public exam calendar).
const OPEN_PATHS = ['/login', '/register', '/forgot-password', '/faq', '/exams']

/**
 * Every signed-in account must confirm its email before using the app
 * (added 4 Dec 2026 to stop sign-ups with fake email addresses).
 * Phone numbers are checked separately over WhatsApp when someone buys a PDF.
 */
export default function EmailVerifyGate({ children }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  if (!user || user.emailVerified || OPEN_PATHS.includes(pathname)) return children
  return <VerifyScreen user={user} />
}

function VerifyScreen({ user }) {
  const { logout } = useAuth()
  const [sent, setSent] = useState(() => {
    try { return sessionStorage.getItem(JUST_SENT_KEY) === user.uid } catch { return false }
  })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function isConfirmed() {
    const u = auth.currentUser
    if (!u) return false
    await u.reload()
    if (!u.emailVerified) return false
    await u.getIdToken(true)
    try { sessionStorage.removeItem(JUST_SENT_KEY) } catch {}
    window.location.reload()
    return true
  }

  // Coming back to the app after tapping the link in the email → check by itself.
  useEffect(() => {
    function onBack() {
      if (document.visibilityState === 'visible') isConfirmed().catch(() => {})
    }
    document.addEventListener('visibilitychange', onBack)
    window.addEventListener('focus', onBack)
    return () => {
      document.removeEventListener('visibilitychange', onBack)
      window.removeEventListener('focus', onBack)
    }
  }, [])

  async function send() {
    setBusy(true); setMsg('')
    try {
      await sendEmailVerification(auth.currentUser || user, { url: window.location.origin + '/' })
      setSent(true)
      try { sessionStorage.setItem(JUST_SENT_KEY, user.uid) } catch {}
    } catch (e) {
      setMsg(e?.code === 'auth/too-many-requests'
        ? 'An email was sent just now. Please wait a few minutes before asking again.'
        : 'Could not send the email. Please check your internet and try again.')
    }
    setBusy(false)
  }

  async function check() {
    setBusy(true); setMsg('')
    try {
      if (!(await isConfirmed())) setMsg('Not confirmed yet. Open the link in the email first (check Spam / Promotions too).')
    } catch {
      setMsg('Could not check right now. Please try again.')
    }
    setBusy(false)
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="card p-6 rounded-[28px] text-center"
        style={{ background: 'radial-gradient(120% 80% at 50% 0%, var(--accent-soft) 0%, transparent 60%), var(--card)' }}>
        <div className="text-4xl mb-3" aria-hidden="true">📧</div>
        <div className="display text-2xl mb-2">Confirm your email</div>
        <p className="text-sm mb-1 leading-snug" style={{ color: 'var(--text2)' }}>
          {sent ? 'We sent a confirmation link to' : 'Before you start, please confirm that this email is yours:'}
        </p>
        <p className="text-sm font-semibold mb-3 break-all">{user.email}</p>
        <p className="text-xs mb-5 leading-snug" style={{ color: 'var(--text2)' }}>
          {sent
            ? 'Open the email from noreply@how-come-80e31.firebaseapp.com and tap the link (check Spam / Promotions too). Then come back here.'
            : 'Tap the button below and we will email you a link. It takes less than a minute.'}
          <br />ഇമെയിലിൽ വരുന്ന link തുറന്ന് confirm ചെയ്താൽ മതി.
        </p>

        {msg && <p className="text-xs mb-3" style={{ color: '#dc2626' }}>{msg}</p>}

        {sent ? (
          <>
            <button onClick={check} disabled={busy}
              className="btn-solid w-full h-11 rounded-full font-semibold text-[15px]" style={{ opacity: busy ? 0.7 : 1 }}>
              {busy ? 'Checking…' : "I've confirmed it"}
            </button>
            <button onClick={send} disabled={busy} className="w-full h-10 mt-2 rounded-full text-sm font-semibold"
              style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}>
              Send the email again
            </button>
          </>
        ) : (
          <button onClick={send} disabled={busy}
            className="btn-solid w-full h-11 rounded-full font-semibold text-[15px]" style={{ opacity: busy ? 0.7 : 1 }}>
            {busy ? 'Sending…' : 'Send confirmation email'}
          </button>
        )}

        <div className="text-xs mt-4" style={{ color: 'var(--text2)' }}>
          Wrong email?{' '}
          <button onClick={() => logout()} style={{ color: 'var(--accent)', background: 'none', border: 'none', padding: 0, fontWeight: 600 }}>
            Log out and sign up again
          </button>
        </div>
      </div>
    </div>
  )
}
