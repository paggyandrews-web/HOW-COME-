import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { sendEmailVerification } from 'firebase/auth'
import { useAuth } from '../contexts/AuthContext'
import { auth } from '../firebase/config'
import { createOrder, confirmPayment, loadRazorpay, errorText, isAndroidApp, PRODUCT_ID, POLICY_LINKS } from '../utils/shop'
import products from '../../functions/products.json'

const P = products[PRODUCT_ID]
const ML = P.books.filter(b => b.group === 'ml').map(b => b.title)
const EN = P.books.filter(b => b.group === 'en').map(b => b.title)
const PAGES = P.books.reduce((n, b) => n + b.pages, 0)

const box = { background: 'var(--surface)', border: '1px solid var(--border)' }
const input = { background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }

function Step({ n, title, children }) {
  return (
    <div className="flex gap-3 mb-3">
      <div className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold"
        style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>{n}</div>
      <div>
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>{children}</div>
      </div>
    </div>
  )
}

export function PolicyLinks() {
  return (
    <div className="text-xs text-center flex flex-wrap justify-center gap-x-3 gap-y-1 mt-4" style={{ color: 'var(--text2)' }}>
      {POLICY_LINKS.map(([t, h]) => (
        <a key={h} href={h} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text2)' }}>{t}</a>
      ))}
    </div>
  )
}

export function VerifyEmail({ user, next = '/store' }) {
  const [sent, setSent] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function send() {
    setBusy(true); setMsg('')
    try {
      await sendEmailVerification(user, { url: window.location.origin + next })
      setSent(true)
    } catch (e) {
      setMsg(e?.code === 'auth/too-many-requests' ? 'Email already sent. Please wait a few minutes before asking again.' : 'Could not send the email. Please try again.')
    }
    setBusy(false)
  }
  async function check() {
    setBusy(true); setMsg('')
    await auth.currentUser.reload()
    await auth.currentUser.getIdToken(true)
    if (auth.currentUser.emailVerified) window.location.reload()
    else setMsg('Not confirmed yet. Open the link in the email first (check Spam / Promotions too).')
    setBusy(false)
  }
  return (
    <div className="rounded-xl p-4" style={box}>
      <div className="text-sm font-semibold mb-1">Step 1: Confirm your email</div>
      <p className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
        Your email <b>{user.email}</b> is printed on your copy, so we need to know it's really yours.
        {sent ? ' We sent you a link from noreply@how-come-80e31.firebaseapp.com. Open it (check Spam / Promotions too), then come back here.' : ''}
      </p>
      {msg && <p className="text-xs mb-2" style={{ color: '#dc2626' }}>{msg}</p>}
      <div className="flex gap-2">
        <button onClick={send} disabled={busy} className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
          style={{ background: sent ? 'var(--surface)' : 'var(--accent)', color: sent ? 'var(--text)' : 'var(--accent-text)', border: sent ? '1px solid var(--border)' : 'none' }}>
          {sent ? 'Send again' : 'Send confirmation email'}
        </button>
        {sent && (
          <button onClick={check} disabled={busy} className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>
            I've confirmed it
          </button>
        )}
      </div>
    </div>
  )
}

export default function Store() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [owned, setOwned] = useState(false)
  const [busy, setBusy] = useState(false)
  const shownName = name || profile?.name || user?.displayName || ''

  if (isAndroidApp()) {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <div className="card rounded-2xl p-6 text-center">
          <h1 className="font-bold text-lg mb-2">Study materials</h1>
          <p className="text-sm mb-4" style={{ color: 'var(--text2)' }}>Already bought something? Your books are in My Purchases.</p>
          <Link to="/purchases" className="inline-block px-5 py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>My Purchases</Link>
        </div>
      </div>
    )
  }

  async function buy() {
    setError(''); setOwned(false)
    const nm = shownName.trim()
    if (nm.length < 2) { setError('Please type your full name. It is printed on your copy.'); return }
    setBusy(true)
    try {
      const ok = await loadRazorpay()
      if (!ok) throw new Error('Could not open the payment window. Check your internet and try again.')
      const o = await createOrder({ productId: PRODUCT_ID, name: nm })
      const rzp = new window.Razorpay({
        key: o.keyId,
        amount: o.amount,
        currency: o.currency,
        order_id: o.rzpOrderId,
        name: 'HOW COME?',
        description: o.productName,
        image: window.location.origin + '/icon-192.png',
        prefill: { name: o.name, email: o.email },
        notes: { orderCode: o.orderCode },
        theme: { color: '#1a9d8e' },
        handler: async resp => {
          try {
            await confirmPayment({ orderCode: o.orderCode, ...resp })
          } catch (e) { /* the Razorpay webhook will still mark it paid */ }
          navigate(`/purchases?new=${o.orderCode}`)
        },
        modal: { ondismiss: () => setBusy(false) },
      })
      rzp.on('payment.failed', r => setError(r?.error?.description || 'Payment failed. No money was taken, or it will be refunded automatically.'))
      rzp.open()
    } catch (e) {
      if (e?.code === 'functions/already-exists') setOwned(true)
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-6">
      <div className="card rounded-2xl p-5 mb-4">
        <div className="text-xs font-semibold tracking-wide mb-1" style={{ color: 'var(--accent)' }}>HOW COME? STUDY PACK</div>
        <h1 className="font-bold text-xl leading-snug">{P.name}</h1>
        <p className="text-sm mt-2" style={{ color: 'var(--text2)' }}>
          Real Kerala PSC questions from 2020 to 2026, paper-wise and topic-wise, with the final answer keys marked.
          {` ${P.books.length} PDF books · ${PAGES.toLocaleString('en-IN')} pages.`}
        </p>
        <div className="flex items-end gap-2 mt-4">
          <div className="text-3xl font-extrabold">₹{P.price}</div>
          <div className="text-xs mb-1.5" style={{ color: 'var(--text2)' }}>one-time · next update FREE, then ₹{P.update_price} per update</div>
        </div>
      </div>

      <div className="card rounded-2xl p-5 mb-4">
        <h2 className="font-semibold mb-2">What's inside</h2>
        <div className="rounded-lg p-3 mb-3 text-sm" style={box}>
          <b>Full Question Papers 2020–2026</b> – every paper in exam order, answer key marked.
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs" style={{ color: 'var(--text2)' }}>
          <div>
            <div className="font-semibold mb-1" style={{ color: 'var(--text)' }}>Topic-wise · Malayalam medium ({ML.length})</div>
            {ML.map(t => <div key={t}>✓ {t}</div>)}
          </div>
          <div>
            <div className="font-semibold mb-1" style={{ color: 'var(--text)' }}>Topic-wise · English medium ({EN.length})</div>
            {EN.map(t => <div key={t}>✓ {t}</div>)}
          </div>
        </div>
      </div>

      <div className="card rounded-2xl p-5 mb-4">
        <h2 className="font-semibold mb-3">How you get it</h2>
        <Step n="1" title="Pay securely">UPI, card, net banking or wallet through Razorpay.</Step>
        <Step n="2" title="Tap “Get your PDF on WhatsApp”">Send the ready-made message from your own WhatsApp. This confirms your number.</Step>
        <Step n="3" title="Download your personal copy">From My Purchases, any time. Usually ready within minutes.</Step>
        <p className="text-xs mt-2 p-3 rounded-lg" style={{ ...box, color: 'var(--text2)' }}>
          🔒 Your name, email and phone number are printed on every page of your copy. Please don't share it – shared copies are traced back to the buyer.
        </p>
      </div>

      <div className="card rounded-2xl p-5">
        {!user ? (
          <div className="text-center">
            <p className="text-sm mb-3" style={{ color: 'var(--text2)' }}>Sign in or create a free account to buy.</p>
            <div className="flex gap-2 justify-center">
              <Link to="/login" state={{ from: '/store' }} className="px-5 py-2.5 rounded-xl text-sm font-semibold"
                style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>Sign in</Link>
              <Link to="/register" state={{ from: '/store' }} className="px-5 py-2.5 rounded-xl text-sm font-semibold"
                style={{ border: '1px solid var(--border)' }}>Create account</Link>
            </div>
          </div>
        ) : !user.emailVerified ? (
          <VerifyEmail user={user} />
        ) : (
          <div>
            <label className="block text-sm font-medium mb-1">Your full name (printed on your copy)</label>
            <input value={shownName} onChange={e => setName(e.target.value)} maxLength={60}
              className="w-full rounded-lg px-3 py-2 text-sm mb-1" style={input} />
            <p className="text-xs mb-3" style={{ color: 'var(--text2)' }}>Email on your copy: {user.email}</p>
            {error && (
              <div className="mb-3 p-3 rounded-lg text-sm" style={{ background: '#fef2f2', color: '#dc2626' }}>
                {error} {owned && <Link to="/purchases" style={{ color: '#dc2626', textDecoration: 'underline' }}>My Purchases</Link>}
              </div>
            )}
            <button onClick={buy} disabled={busy} className="w-full py-3 rounded-xl font-semibold"
              style={{ background: 'var(--accent)', color: 'var(--accent-text)', opacity: busy ? 0.7 : 1 }}>
              {busy ? 'Opening payment…' : `Pay ₹${P.price}`}
            </button>
            <p className="text-xs text-center mt-2" style={{ color: 'var(--text2)' }}>
              By paying you agree to our <a href="/terms-and-conditions.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>Terms</a> and <a href="/refund-policy.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>Refund Policy</a>.
            </p>
          </div>
        )}
      </div>
      <PolicyLinks />
    </div>
  )
}
