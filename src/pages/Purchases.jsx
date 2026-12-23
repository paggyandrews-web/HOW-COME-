import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { listPurchases, getDownloadLink, errorText, isAndroidApp, PRODUCT_ID, STORE_OPEN } from '../utils/shop'
import { PolicyLinks, VerifyEmail, upgradeTargets, bookCount } from './Store'
import products from '../../functions/products.json'

const box = { background: 'var(--surface)', border: '1px solid var(--border)' }
const OWNED = s => s === 'paid' || s === 'verified'
// Upgrade offers shown under an order: targets the buyer doesn't already have (directly or inside a bigger product),
// shown only under the owned product that gives the biggest credit, priced as the difference.
function upgradeOffers(o, orders) {
  if (!OWNED(o.status)) return []
  const mine = orders.filter(x => OWNED(x.status)).map(x => x.productId)
  const me = products[o.productId]
  return upgradeTargets(me).filter(t => products[t]?.on_sale !== false && !mine.includes(t)
      && !mine.some(id => (products[id]?.includes || []).includes(t))
      && !mine.some(id => id !== o.productId && upgradeTargets(products[id]).includes(t)
        && (products[id].price > me.price || (products[id].price === me.price && mine.indexOf(id) < mine.indexOf(o.productId)))))
    .map(to => ({ to, price: products[to].price - me.price }))
}

// section titles per product (products.json 'labels'), in the order the books are listed
const groupsOf = o => Object.entries((products[o.productId] || {}).labels || { full: 'Books' })

function DownloadButton({ order, id, label, sub }) {
  const [state, setState] = useState('idle')   // idle | working | done | error
  const [msg, setMsg] = useState('')
  async function go() {
    setState('working'); setMsg('')
    try {
      const { url } = await getDownloadLink(order.code, id)
      setState('done')
      window.location.href = url
    } catch (e) {
      setState('error'); setMsg(errorText(e))
    }
  }
  return (
    <div className="flex items-center justify-between gap-3 py-2" style={{ borderBottom: '1px solid var(--border)' }}>
      <div className="min-w-0">
        <div className="text-sm truncate">{label}</div>
        <div className="text-xs" style={{ color: state === 'error' ? '#dc2626' : 'var(--text2)' }}>
          {state === 'working' ? 'Preparing your personal copy… (big books take up to 2 minutes)' : state === 'error' ? msg : sub}
        </div>
      </div>
      <button onClick={go} disabled={state === 'working'} className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold"
        style={{ background: state === 'done' ? 'var(--surface)' : 'var(--accent)', color: state === 'done' ? 'var(--text)' : 'var(--accent-text)',
          border: state === 'done' ? '1px solid var(--border)' : 'none', opacity: state === 'working' ? 0.6 : 1 }}>
        {state === 'working' ? 'Wait…' : state === 'done' ? 'Again' : 'Download'}
      </button>
    </div>
  )
}

function WhatsAppStep({ order, onCheck }) {
  const [copied, setCopied] = useState(false)
  const number = order.waLink.match(/wa\.me\/(\d+)/)?.[1] || ''
  return (
    <div className="rounded-xl p-4" style={{ ...box, borderColor: '#25D366' }}>
      <div className="text-sm font-semibold mb-1">{order.amount ? '✅ Payment received. One last step:' : '🎁 Your free copy is ready. One last step:'}</div>
      <p className="text-xs mb-3" style={{ color: 'var(--text2)' }}>
        Tap the button and press <b>Send</b> in WhatsApp. This confirms your phone number, which is printed on your copy.
        Your books unlock here right after.
      </p>
      <a href={order.waLink} target="_blank" rel="noopener noreferrer" onClick={onCheck}
        className="block text-center w-full py-3 rounded-xl font-semibold text-sm"
        style={{ background: '#25D366', color: '#fff' }}>
        Get your PDF on WhatsApp
      </a>
      <p className="text-xs mt-3" style={{ color: 'var(--text2)' }}>
        WhatsApp on a different phone? Send this exact message to <b>{number.length === 12 ? `+91 ${number.slice(2, 7)} ${number.slice(7)}` : `+${number}`}</b>:
      </p>
      <div className="flex items-center gap-2 mt-1">
        <code className="flex-1 text-xs px-2 py-1.5 rounded" style={box}>{order.waText}</code>
        <button className="text-xs px-2 py-1.5 rounded" style={box}
          onClick={() => { navigator.clipboard?.writeText(order.waText); setCopied(true) }}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
    </div>
  )
}

export default function Purchases() {
  const { user, loading: authLoading } = useAuth()
  const newCode = new URLSearchParams(useLocation().search).get('new')
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const polls = useRef(0)
  const timer = useRef(null)

  async function load() {
    try {
      const o = await listPurchases()
      setOrders(o); setError('')
      return o
    } catch (e) { setError(errorText(e)); return null }
  }

  // After payment (or after tapping the WhatsApp button) keep checking for a few minutes
  // until the order shows up as paid / verified.
  function poll() {
    clearTimeout(timer.current)
    polls.current = 0
    const tick = async () => {
      const o = await load()
      const waiting = !o || (newCode && !o.some(x => x.code === newCode)) || o.some(x => x.status === 'paid')
      if (waiting && ++polls.current < 40) timer.current = setTimeout(tick, 5000)
    }
    tick()
  }

  useEffect(() => {
    if (!user) return
    poll()
    return () => clearTimeout(timer.current)
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps

  if (authLoading) return null
  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <div className="card rounded-2xl p-6 text-center">
          <h1 className="font-bold text-lg mb-2">My PDF</h1>
          <p className="text-sm mb-4" style={{ color: 'var(--text2)' }}>Sign in with the account you used to buy.</p>
          <Link to="/login" state={{ from: '/purchases' }} className="inline-block px-5 py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>Sign in</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-6">
      <h1 className="font-bold text-xl mb-4">My PDF</h1>
      {error && <div className="mb-3 p-3 rounded-lg text-sm" style={{ background: '#fef2f2', color: '#dc2626' }}>{error}</div>}
      {orders === null && !error && <p className="text-sm" style={{ color: 'var(--text2)' }}>Loading…</p>}
      {orders && newCode && !orders.some(o => o.code === newCode) && (
        <div className="card rounded-2xl p-4 mb-4 text-sm">
          Confirming your payment for order <b>{newCode}</b>… This usually takes a few seconds. If money was debited it will appear here automatically.
        </div>
      )}
      {orders && orders.length === 0 && !newCode && (
        <div className="card rounded-2xl p-6 text-center text-sm" style={{ color: 'var(--text2)' }}>
          You haven't bought anything yet.
          {STORE_OPEN && !isAndroidApp() && <div className="mt-3"><Link to="/store" style={{ color: 'var(--accent)' }} className="font-semibold">See the PSC PYQ Pack →</Link></div>}
        </div>
      )}
      {orders && orders.map(o => (
        <div key={o.code} className="card rounded-2xl p-5 mb-4">
          <div className="flex justify-between items-start gap-3 mb-3">
            <div>
              <div className="font-semibold leading-snug">{o.productName}</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>
                Order {o.code} · {o.amount ? `₹${o.amount}` : 'Free (member gift)'}{o.paidAt ? ` · ${new Date(o.paidAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
              </div>
            </div>
            <span className="text-xs px-2 py-1 rounded-full font-semibold" style={{
              background: o.status === 'verified' ? 'rgba(26,157,142,0.15)' : o.status === 'paid' ? 'rgba(37,211,102,0.15)' : 'rgba(220,38,38,0.12)',
              color: o.status === 'refunded' ? '#dc2626' : 'var(--accent)' }}>
              {o.status === 'verified' ? 'Ready' : o.status === 'paid' ? 'Paid' : 'Refunded'}
            </span>
          </div>
          {o.status !== 'refunded' && !user.emailVerified && <div className="mb-3"><VerifyEmail user={user} next="/purchases" /></div>}
          {o.status === 'paid' && <WhatsAppStep order={o} onCheck={poll} />}
          {o.status === 'verified' && user.emailVerified && (
            <>
              <p className="text-xs mb-3 p-3 rounded-lg" style={{ ...box, color: 'var(--text2)' }}>
                Licensed to <b>{o.name}</b> · {o.phone} · {o.email}. Each book is stamped with these details when you download it.
              </p>
              <DownloadButton order={o} id="letter" label="⭐ Your thank-you letter & receipt" sub="2 pages" />
              {groupsOf(o).map(([g, title]) => {
                const list = (o.books || []).filter(b => b.group === g)
                if (!list.length) return null
                return (
                  <div key={g} className="mt-4">
                    <div className="text-xs font-semibold tracking-wide mb-1" style={{ color: 'var(--accent)' }}>{title.toUpperCase()}</div>
                    {list.map(b => <DownloadButton key={b.id} order={o} id={b.id} label={b.title} sub={`${b.pages} pages · ${b.mb} MB`} />)}
                  </div>
                )
              })}
            </>
          )}
          {STORE_OPEN && !isAndroidApp() && upgradeOffers(o, orders).map(({ to, price }) => (
            <Link key={to} to={to === PRODUCT_ID ? '/store' : `/store?p=${to}`} className="block mt-4 p-3 rounded-xl text-sm" style={{ ...box, borderColor: 'var(--accent)', textDecoration: 'none', color: 'inherit' }}>
              ⬆️ <b>Upgrade to the {to === PRODUCT_ID ? `${bookCount(products[to])}-book full PSC PYQ Pack` : to === 'papers-plus1-2026' ? 'Full Papers + 1 Topic-wise Book pack' : `${bookCount(products[to])}-book ${products[to].short.replace(/ 20\d\d-20\d\d$/, '')}`} for ₹{price}</b>
              <span className="block text-xs mt-0.5" style={{ color: 'var(--text2)' }}>{to === PRODUCT_ID ? 'All subjects, paper-wise and topic-wise' : to === 'papers-plus1-2026' ? 'Every question paper of all subjects, plus one more topic-wise book of your choice' : 'English and Malayalam, paper-wise and topic-wise'}. You only pay the difference.</span>
            </Link>
          ))}
        </div>
      ))}
      <p className="text-xs text-center mt-2" style={{ color: 'var(--text2)' }}>
        Need help? Email <a href="mailto:howcomepsc@hotmail.com" style={{ color: 'var(--accent)' }}>howcomepsc@hotmail.com</a> with your order code.
      </p>
      <PolicyLinks />
    </div>
  )
}
