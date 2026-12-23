import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { sendEmailVerification } from 'firebase/auth'
import { useAuth } from '../contexts/AuthContext'
import { auth } from '../firebase/config'
import { createOrder, checkCoupon, confirmPayment, loadRazorpay, errorText, isAndroidApp, listPurchases, PRODUCT_ID, SET_ID, STORE_OPEN, policyLinks } from '../utils/shop'
import products from '../../functions/products.json'

const P = products[PRODUCT_ID]
const ML = P.books.filter(b => b.group === 'ml').map(b => b.title)
const EN = P.books.filter(b => b.group === 'en').map(b => b.title)
const SUB = P.books.filter(b => b.group === 'sub')   // English-only / Malayalam-only paper-wise books (2026-12-03)
const PAGES = P.books.reduce((n, b) => n + b.pages, 0)
// "upgrade_to" is one product id or a list (₹199 sets upgrade to the ₹299 set or the ₹699 pack)
export const upgradeTargets = p => [].concat(p?.upgrade_to || []).filter(id => products[id])
// ₹349 Full Papers product: the buyer picks 1 topic-wise book from the full pack (products.json 'pick', 2026-12-04)
export const pickOptions = p => p?.pick ? products[p.pick.from].books.filter(b => p.pick.groups.includes(b.group) && !(p.pick.exclude || []).includes(b.id)) : []
export const bookCount = p => p.books.length + (p.pick?.count || 0)
const books = n => `${n} book${n === 1 ? '' : 's'}`
// ₹9 any-1-topic-wise-book offer (products.json 'offer', 2026-12-08): shown with a countdown until offer.ends
export const OFFER_ID = 'topic9-offer-2026'
export const offerEnd = p => p?.offer?.ends ? new Date(p.offer.ends).getTime() : null
export const offerLive = p => !p?.offer?.ends || Date.now() < offerEnd(p)
function useNow() {
  const [t, setT] = useState(Date.now())
  useEffect(() => { const id = setInterval(() => setT(Date.now()), 1000); return () => clearInterval(id) }, [])
  return t
}
export function Countdown({ end, small = false }) {
  const t = useNow()
  const left = Math.max(0, end - t)
  if (!left) return <span className="text-sm font-semibold" style={{ color: '#dc2626' }}>Offer ended</span>
  const parts = [[Math.floor(left / 86400000), 'days'], [Math.floor(left / 3600000) % 24, 'hrs'],
    [Math.floor(left / 60000) % 60, 'min'], [Math.floor(left / 1000) % 60, 'sec']]
  const urgent = left < 86400000
  return (
    <div className="flex gap-1.5" aria-label="Time left in the offer">
      {parts.map(([v, l]) => (
        <div key={l} className="flex flex-col items-center">
          <div className={`${small ? 'w-9 h-9 text-base' : 'w-12 h-12 text-xl'} rounded-lg flex items-center justify-center font-extrabold tabular-nums`}
            style={{ background: urgent ? '#7f1d1d' : '#1e293b', color: '#fff' }}>{String(v).padStart(2, '0')}</div>
          <div className="text-[10px] font-semibold uppercase mt-0.5 tracking-wide" style={{ color: urgent ? '#dc2626' : 'var(--text2)' }}>{l}</div>
        </div>
      ))}
    </div>
  )
}
const END_TEXT = 'Sunday 13 Dec, 11:59 PM'
const Free = () => <b style={{ color: '#dc2626' }}>FREE</b>
// One line per product about new editions (2026-12-04): only the ₹699 pack gets the next update free
export const updateText = () => null   // new-edition update offers are not advertised (2026-12-18)
const TABS = [
  [OFFER_ID, 'Any 1 topic-wise book', <b style={{ color: '#dc2626' }}>₹9 offer · till {END_TEXT}</b>],
  [PRODUCT_ID, 'Topic-wise PYQ Pack', 'all subjects'],
  ['papers-plus1-2026', 'Full Papers + 1', <>+ 1 topic-wise book <Free /></>],
  [SET_ID, 'English & Malayalam', '2 subjects'],
  ['en-set-2026', 'English only', 'General English'],
  ['ml-set-2026', 'Malayalam only', 'Regional Language'],
  ['ldtypist-gk-2026', 'LD Typist GK', <>GK + Current Affairs <Free /></>],
].filter(([id]) => products[id] && products[id].on_sale !== false)
const BLURB = {
  [OFFER_ID]: <>Try a HOW COME topic-wise PYQ book for just ₹9. Pick any one subject, in Malayalam or English medium – every question PSC asked on it from 2020 to 2026, topic-wise, with the final answer keys marked. (The English and Malayalam subject books are not part of this offer.) <b>One per person, for first-time buyers only. Offer ends {END_TEXT}.</b></>,
  'papers-plus1-2026': <>Every Kerala PSC question paper from 2020 to 2026 (all subjects, in exam order, final answer keys marked) – plus one topic-wise PYQ book of your choice, <Free />.</>,
  [SET_ID]: 'Every General English and Malayalam (Regional Language) question PSC asked from 2020 to 2026 – paper-wise and topic-wise, with the final answer keys marked.',
  'en-set-2026': 'Every General English question PSC asked from 2020 to 2026 – paper-wise (by test date) and topic-wise (27 syllabus topics), with the final answer keys marked.',
  'ldtypist-gk-2026': <>Every General Knowledge question of the LD Typist (Typewriter) syllabus that PSC asked from 2020 to 2026 – Facts about India, Facts about Kerala and the Kerala Renaissance, topic-wise in syllabus order, final answer keys marked. Plus the Current Affairs topic-wise book (2024–2026), <Free />.</>,
  'ml-set-2026': 'Every Malayalam (Regional Language) question PSC asked from 2020 to 2026 – paper-wise (by test date) and topic-wise (syllabus topics), with the final answer keys marked.',
}

const box = { background: 'var(--surface)', border: '1px solid var(--border)' }
const input = { background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }

// Free sample PDFs in public/samples (real pages of each book + a "get the full book" page), 2026-12-04
const SAMPLE = {
  full: ['Full Question Papers', '1 complete paper', '/samples/full-papers-sample.pdf'],
  gep: ['General English papers', 'first 4 papers', '/samples/general-english-papers-sample.pdf'],
  mlp: ['Malayalam papers', 'first 4 papers', '/samples/malayalam-papers-sample.pdf'],
  ent: ['English topic-wise book', '2 chapters', '/samples/english-topic-wise-sample.pdf'],
  mlt: ['Malayalam topic-wise book', '3 chapters', '/samples/malayalam-topic-wise-sample.pdf'],
  khs: ['Kerala History topic-wise book', '2 sections', '/samples/kerala-history-sample.pdf'],
  bio: ['Biology & Public Health topic-wise book', '2 sections', '/samples/biology-sample.pdf'],
  cmp: ['Computer topic-wise book', '2 sections', '/samples/computer-sample.pdf'],
  ltg: ['LD Typist GK topic-wise book', '3 sections', '/samples/ld-typist-gk-sample.pdf'],
}
const SAMPLES_FOR = {
  [PRODUCT_ID]: ['ent', 'mlt', 'khs', 'bio', 'cmp'],
  'papers-plus1-2026': ['full', 'ent', 'mlt', 'khs', 'bio', 'cmp'],
  [SET_ID]: ['gep', 'mlp', 'ent', 'mlt'],
  'en-set-2026': ['gep', 'ent'],
  'ml-set-2026': ['mlp', 'mlt'],
  'ldtypist-gk-2026': ['ltg'],
  [OFFER_ID]: ['khs', 'bio', 'cmp'],
}

function Samples({ pid }) {
  const list = (SAMPLES_FOR[pid] || []).map(k => SAMPLE[k])
  if (!list.length) return null
  return (
    <div className="card rounded-2xl p-5 mb-4">
      <h2 className="font-semibold mb-1">See before you buy</h2>
      <p className="text-xs mb-3" style={{ color: 'var(--text2)' }}>Real pages from the books, with the full contents. Free parts open; the rest is locked. No sign-in needed.</p>
      <div className="flex flex-col gap-2">
        {list.map(([t, what, href]) => (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer"
            className="rounded-lg p-3 text-sm flex items-center gap-3" style={box}>
            <span className="text-lg">📄</span>
            <span className="flex-1 min-w-0"><b>{t}</b><span className="text-xs" style={{ color: 'var(--text2)' }}> · {what}</span></span>
            <span className="shrink-0 text-xs font-semibold" style={{ color: 'var(--accent)' }}>View sample →</span>
          </a>
        ))}
      </div>
    </div>
  )
}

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
      {policyLinks().map(([t, h]) => (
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

function PickBook({ prod, pick, setPick }) {
  const opts = pickOptions(prod)
  const chosen = opts.find(b => b.id === pick)
  const only = !prod.books.length   // ₹9 offer: the picked book is the whole product
  return (
    <div className="rounded-lg p-3 text-sm" style={{ ...box, borderColor: chosen ? 'var(--accent)' : 'var(--border)' }}>
      {only ? <><b>1 topic-wise book</b> – choose any one:</> : <><b>+ 1 topic-wise book <Free /></b> – choose any one:</>}
      <select value={pick} onChange={e => setPick(e.target.value)}
        className="w-full rounded-lg px-3 py-2.5 text-sm mt-2" style={input}>
        <option value="">Choose your {only ? '' : 'free '}topic-wise book…</option>
        {Object.entries(prod.pick.mediums || {}).map(([g, label]) => (
          <optgroup key={g} label={`Topic-wise · ${label}`}>
            {opts.filter(b => b.group === g).map(b => (
              <option key={b.id} value={b.id}>{b.title} · {b.pages} pages</option>
            ))}
          </optgroup>
        ))}
      </select>
      {chosen && (
        <div className="text-xs mt-2" style={{ color: 'var(--accent)' }}>
          ✓ {chosen.title} ({prod.pick.mediums?.[chosen.group]}) · {chosen.pages} pages
        </div>
      )}
    </div>
  )
}

function Inside({ prod, pick, setPick }) {
  if (prod.pick) {
    return (
      <>
        {prod.books.map(b => (
          <div key={b.id} className="rounded-lg p-3 mb-3 text-sm" style={box}>
            <b>{b.title.replace(/ \(all subjects\)$/, '')}</b> – every paper of all subjects, in exam order, answer key marked
            <span className="text-xs" style={{ color: 'var(--text2)' }}> · {b.pages.toLocaleString('en-IN')} pages</span>
          </div>
        ))}
        <PickBook prod={prod} pick={pick} setPick={setPick} />
      </>
    )
  }
  const groups = [...new Set(prod.books.map(b => b.group))]
  if (prod === P) {
    return (
      <>
        {SUB.length > 0 && (
          <div className="rounded-lg p-3 mb-3 text-sm" style={box}>
            <b>Subject-wise question papers</b> – {SUB.map(x => x.title.replace(/ Question Papers.*$/, '')).join(' and ')} sections pulled out of every paper, by test date.
          </div>
        )}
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
      </>
    )
  }
  return groups.map(g => (
    <div key={g} className="mb-3">
      <div className="text-xs font-semibold mb-1" style={{ color: 'var(--text)' }}>{(prod.labels || {})[g] || g}{g === 'bonus' && <> · <Free /></>}</div>
      {prod.books.filter(b => b.group === g).map(b => (
        <div key={b.id} className="rounded-lg p-3 mb-2 text-sm" style={box}>
          <b>{b.title}</b> <span className="text-xs" style={{ color: 'var(--text2)' }}>· {b.pages.toLocaleString('en-IN')} pages</span>
        </div>
      ))}
    </div>
  ))
}

export default function Store() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const pid = products[params.get('p')]?.on_sale ? params.get('p') : PRODUCT_ID
  const prod = products[pid]
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [owned, setOwned] = useState(false)
  const [busy, setBusy] = useState(false)
  const [mine, setMine] = useState([])   // productIds this user already owns
  const [pick, setPick] = useState('')   // chosen free topic-wise book (₹349 product)
  const [couponText, setCouponText] = useState('')   // one-time coupon codes (2026-12-06)
  const [coupon, setCoupon] = useState(null)
  const [couponMsg, setCouponMsg] = useState('')
  const [couponBusy, setCouponBusy] = useState(false)
  const shownName = name || profile?.name || user?.displayName || ''
  const tick = useNow()   // re-render every second so the offer disappears at the deadline
  const offerP = products[OFFER_ID]
  const offerOn = !!offerP && offerP.on_sale !== false && offerLive(offerP)
  const ended = !!prod.offer && !offerLive(prod)
  const notFirst = !!prod.offer?.first_purchase_only && mine.length > 0
  const freeWord = prod.books.length ? 'free ' : ''

  useEffect(() => {
    let live = true
    if (user) listPurchases().then(o => { if (live) setMine(o.filter(x => x.status === 'paid' || x.status === 'verified').map(x => x.productId)) }).catch(() => {})
    return () => { live = false }
  }, [user])
  useEffect(() => { setError(''); setOwned(false); setCoupon(null); setCouponMsg('') }, [pid])
  const firstPid = useRef(pid)
  useEffect(() => {
    if (pid === firstPid.current) return
    firstPid.current = null
    requestAnimationFrame(() => document.getElementById(`pack-${pid}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }, [pid])

  // Set owners pay only the difference (the owned product with the biggest credit counts); bigger products already include smaller ones.
  const upgradeFrom = Object.entries(products).filter(([id, p]) => upgradeTargets(p).includes(pid) && mine.includes(id))
    .sort((a, b) => b[1].price - a[1].price)[0]
  const basePrice = upgradeFrom ? prod.price - upgradeFrom[1].price : prod.price
  const price = coupon ? Math.max(1, basePrice - coupon.amountOff) : basePrice

  async function applyCoupon() {
    const code = couponText.trim()
    if (!code) return
    setCouponBusy(true); setCouponMsg('')
    try {
      const c = await checkCoupon({ code, productId: pid })
      setCoupon(c); setCouponMsg(`Coupon ${c.code} applied: ₹${c.amountOff} off`)
    } catch (e) { setCoupon(null); setCouponMsg(errorText(e)) }
    setCouponBusy(false)
  }
  const ownsThis = mine.includes(pid)
  const coveredBy = Object.entries(products).find(([id, p]) => (p.includes || []).includes(pid) && mine.includes(id))
  const picked = pickOptions(prod).find(b => b.id === pick)
  const pages = prod.books.reduce((n, b) => n + b.pages, 0) + (picked?.pages || 0)
  // Only the ₹699 pack gets the next update free; the others pay a member price per new edition (2026-12-04)
  const priceNote = 'one-time payment'   // upgrade offers are not advertised (2026-12-18)

  if (isAndroidApp()) {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <div className="card rounded-2xl p-6 text-center">
          <h1 className="font-bold text-lg mb-2">Study materials</h1>
          <p className="text-sm mb-4" style={{ color: 'var(--text2)' }}>Already bought something? Your books are in My PDF.</p>
          <Link to="/purchases" className="inline-block px-5 py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>My PDF</Link>
        </div>
      </div>
    )
  }

  // Nothing on sale (2026-12-23): past buyers still download from My PDF
  if (!STORE_OPEN || !TABS.length) {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <div className="card rounded-2xl p-6 text-center">
          <h1 className="font-bold text-lg mb-2">New topic-wise edition coming soon</h1>
          <p className="text-sm mb-4" style={{ color: 'var(--text2)' }}>The store is closed for now. Already bought something? Your books are still in My PDF.</p>
          <Link to="/purchases" className="inline-block px-5 py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>My PDF</Link>
        </div>
        <PolicyLinks />
      </div>
    )
  }

  async function buy() {
    setError(''); setOwned(false)
    const nm = shownName.trim()
    if (nm.length < 2) { setError('Please type your full name. It is printed on your copy.'); return }
    if (prod.pick && !picked) { setError(`Please choose your ${freeWord}topic-wise book (in "What's inside" above).`); return }
    setBusy(true)
    try {
      const ok = await loadRazorpay()
      if (!ok) throw new Error('Could not open the payment window. Check your internet and try again.')
      const o = await createOrder({ productId: pid, name: nm, ...(prod.pick ? { pickBookId: pick } : {}), ...(coupon ? { couponCode: coupon.code } : {}) })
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
      {offerOn && pid !== OFFER_ID && (
        <button onClick={() => setParams({ p: OFFER_ID })} className="w-full rounded-2xl p-4 mb-4 text-left"
          style={{ background: 'linear-gradient(135deg, #fef3c7 0%, #fee2e2 100%)', color: '#1f2937', border: '2px solid #f59e0b' }}>
          <div className="text-xs font-bold tracking-wide" style={{ color: '#b91c1c' }}>🔥 LIMITED OFFER · ENDS {END_TEXT.toUpperCase()}</div>
          <div className="font-extrabold text-lg leading-snug mt-1">Any 1 topic-wise PYQ book for just ₹9</div>
          <div className="text-xs mt-0.5 mb-3" style={{ color: '#4b5563' }}>Malayalam or English medium · one per person · first purchase only</div>
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <Countdown end={offerEnd(offerP)} small />
            <span className="text-sm font-bold px-3 py-2 rounded-xl" style={{ background: '#b91c1c', color: '#fff' }}>Choose your book →</span>
          </div>
        </button>
      )}
      <h1 className="font-bold text-lg mb-3">Choose your pack</h1>
      <div className="flex flex-col gap-2 mb-4">
        {TABS.filter(([id]) => offerLive(products[id]) || id === pid).map(([id, t, sub]) => {
          const p = products[id], sel = id === pid
          return (
            <div key={id} id={`pack-${id}`} style={{ scrollMarginTop: 12 }}>
              <button onClick={() => setParams(id === PRODUCT_ID ? {} : { p: id })}
                className="w-full rounded-xl p-3 text-left flex items-center gap-3"
                style={{ ...box, borderColor: sel ? 'var(--accent)' : 'var(--border)', borderWidth: sel ? 2 : 1 }}>
                <div className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center"
                  style={{ border: `2px solid ${sel ? 'var(--accent)' : 'var(--border)'}` }}>
                  {sel && <div className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--accent)' }} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold">{t}</div>
                  <div className="text-xs" style={{ color: 'var(--text2)' }}>{books(bookCount(p))} · {sub}</div>
                  {updateText(p) && <div className="text-xs mt-0.5" style={{ color: 'var(--text2)' }}>🔄 {updateText(p)}</div>}
                </div>
                <div className="shrink-0 text-xl font-extrabold">₹{p.price}</div>
              </button>
              {sel && (
                <div className="mt-2 pl-2 border-l-2" style={{ borderColor: 'var(--accent)' }}>
                  <div className="card rounded-2xl p-5 mb-4">
                    <div className="text-xs font-semibold tracking-wide mb-1" style={{ color: prod.offer ? '#dc2626' : 'var(--accent)' }}>{prod.offer ? '🔥 LIMITED ₹9 OFFER' : `HOW COME? STUDY ${pid === PRODUCT_ID ? 'PACK' : 'SET'}`}</div>
                    <h2 className="font-bold text-xl leading-snug">{prod.name}</h2>
                    <p className="text-sm mt-2" style={{ color: 'var(--text2)' }}>
                      {pid === PRODUCT_ID
                        ? 'Real Kerala PSC questions from 2020 to 2026, topic-wise for every subject, with the final answer keys marked.'
                        : BLURB[pid] || BLURB[SET_ID]}
                      {` ${bookCount(prod)} PDF ${books(bookCount(prod)).split(' ')[1]} · ${pages.toLocaleString('en-IN')}${prod.pick && !picked ? '+' : ''} pages.`}
                    </p>
                    {prod.offer && (
                      <div className="mt-4 p-3 rounded-xl" style={{ background: '#fef2f2', border: '1px solid #fecaca' }}>
                        <div className="text-xs font-bold mb-2" style={{ color: '#b91c1c' }}>{ended ? 'THIS OFFER HAS ENDED' : `OFFER ENDS IN · ${END_TEXT}`}</div>
                        {!ended && <Countdown end={offerEnd(prod)} />}
                </div>
              )}
              <div className="flex items-end gap-2 mt-4">
                {(upgradeFrom || coupon) && <div className="text-lg font-bold line-through mb-0.5" style={{ color: 'var(--text2)' }}>₹{prod.price}</div>}
                <div className="text-3xl font-extrabold">₹{price}</div>
                <div className="text-xs mb-1.5" style={{ color: 'var(--text2)' }}>
                  {upgradeFrom ? `upgrade price – you already own the ${upgradeFrom[1].short}` : priceNote}
                </div>
              </div>
              {updateText(prod) && (
                <div className="mt-3 p-3 rounded-lg text-sm" style={box}>
                  🔄 <b>New edition updates:</b> {prod.free_next_update
                    ? <>your <b style={{ color: '#16a34a' }}>next update is FREE</b>, then ₹{prod.update_price} per update.</>
                    : <>when a new edition comes out, you can get it for just ₹{prod.update_price}.</>}
                </div>
              )}
            </div>

            <div className="card rounded-2xl p-5 mb-4">
              <h2 className="font-semibold mb-2">What's inside</h2>
              <Inside prod={prod} pick={pick} setPick={setPick} />
            </div>

            <Samples pid={pid} />

            <div className="card rounded-2xl p-5 mb-4">
              <h2 className="font-semibold mb-3">How you get it</h2>
              <Step n="1" title="Pay securely">UPI, card, net banking or wallet through Razorpay.</Step>
              <Step n="2" title="Tap “Get your PDF on WhatsApp”">Send the ready-made message from your own WhatsApp. This confirms your number.</Step>
              <Step n="3" title="Download your personal copy">From My PDF, any time. Usually ready within minutes.</Step>
              <p className="text-xs mt-2 p-3 rounded-lg" style={{ ...box, color: 'var(--text2)' }}>
                🔒 Your name, email and phone number are printed on every page of your copy. Please don't share it – shared copies are traced back to the buyer.
              </p>
              <p className="text-xs mt-2" style={{ color: 'var(--text2)' }}>Questions? Read the <Link to="/faq" style={{ color: 'var(--accent)' }}>FAQ</Link>.</p>
            </div>

            <div className="card rounded-2xl p-5 mb-2">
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
              ) : ownsThis || coveredBy ? (
                <div className="text-center">
                  <p className="text-sm mb-3" style={{ color: 'var(--text2)' }}>
                    {ownsThis ? 'You already own this.' : `Your ${coveredBy[1].short} already includes these books.`}
                  </p>
                  <Link to="/purchases" className="inline-block px-5 py-2.5 rounded-xl text-sm font-semibold"
                    style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>Open My PDF</Link>
                </div>
              ) : ended ? (
                <div className="text-center">
                  <p className="text-sm mb-3" style={{ color: 'var(--text2)' }}>The ₹9 offer has ended. You can still get a topic-wise book with the Full Papers + 1 pack.</p>
                  <button onClick={() => setParams({ p: 'papers-plus1-2026' })} className="px-5 py-2.5 rounded-xl text-sm font-semibold"
                    style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>See Full Papers + 1</button>
                </div>
              ) : notFirst ? (
                <div className="text-center">
                  <p className="text-sm mb-3" style={{ color: 'var(--text2)' }}>This ₹9 offer is for first-time buyers only, and your account already has a purchase. You can upgrade from My PDF by paying only the difference.</p>
                  <Link to="/purchases" className="inline-block px-5 py-2.5 rounded-xl text-sm font-semibold"
                    style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>Open My PDF</Link>
                </div>
              ) : !user.emailVerified ? (
                <VerifyEmail user={user} />
              ) : (
                <div>
                  <label className="block text-sm font-medium mb-1">Your full name (printed on your copy)</label>
                  <input value={shownName} onChange={e => setName(e.target.value)} maxLength={60}
                    className="w-full rounded-lg px-3 py-2 text-sm mb-1" style={input} />
                  <p className="text-xs mb-3" style={{ color: 'var(--text2)' }}>Email on your copy: {user.email}</p>
                  {!prod.offer && <>
                  <label className="block text-sm font-medium mb-1">Coupon code (optional)</label>
                  <div className="flex gap-2 mb-1">
                    <input value={couponText} onChange={e => { setCouponText(e.target.value.toUpperCase()); setCoupon(null); setCouponMsg('') }}
                      maxLength={30} className="flex-1 min-w-0 rounded-lg px-3 py-2 text-sm" style={input} />
                    <button onClick={applyCoupon} disabled={couponBusy || !couponText.trim()} className="px-4 py-2 rounded-lg text-sm font-semibold"
                      style={{ border: '1px solid var(--border)', opacity: couponBusy || !couponText.trim() ? 0.6 : 1 }}>
                      {couponBusy ? '…' : 'Apply'}
                    </button>
                  </div>
                  {couponMsg && <p className="text-xs mb-1" style={{ color: coupon ? '#16a34a' : '#dc2626' }}>{couponMsg}</p>}
                  </>}
                  <div className="mb-3" />
                  {error && (
                    <div className="mb-3 p-3 rounded-lg text-sm" style={{ background: '#fef2f2', color: '#dc2626' }}>
                      {error} {owned && <Link to="/purchases" style={{ color: '#dc2626', textDecoration: 'underline' }}>My PDF</Link>}
                    </div>
                  )}
                  <button onClick={buy} disabled={busy} className="w-full py-3 rounded-xl font-semibold"
                    style={{ background: 'var(--accent)', color: 'var(--accent-text)', opacity: busy ? 0.7 : 1 }}>
                    {busy ? 'Opening payment…' : `${upgradeFrom ? 'Upgrade for' : 'Pay'} ₹${price}`}
                  </button>
                  {prod.pick && (
                    <p className="text-xs text-center mt-2" style={{ color: picked ? 'var(--text2)' : '#d97706' }}>
                      {picked ? `Your ${freeWord}book: ${picked.title} (${prod.pick.mediums?.[picked.group]})` : `Choose your ${freeWord}topic-wise book above before paying.`}
                    </p>
                  )}
                  <p className="text-xs text-center mt-2" style={{ color: 'var(--text2)' }}>
                    By paying you agree to our <a href="/terms-and-conditions.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>Terms</a> and <a href="/refund-policy.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>Refund Policy</a>.
                  </p>
                </div>
              )}
            </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <PolicyLinks />
    </div>
  )
}
