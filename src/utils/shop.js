// Helpers for the PDF shop (Store + My PDF).
import { httpsCallable } from 'firebase/functions'
import { functions } from '../firebase/config'

// Stamping the biggest book (Full Papers, ~4,400 pages) takes 1-2 minutes on the server.
const call = (name, timeout = 70000) => httpsCallable(functions, name, { timeout })

export const createOrder = data => call('create_order')(data).then(r => r.data)
export const checkCoupon = data => call('check_coupon')(data).then(r => r.data)
export const confirmPayment = data => call('confirm_payment')(data).then(r => r.data)
export const listPurchases = () => call('list_purchases')({}).then(r => r.data.orders)
export const getDownloadLink = (orderCode, bookId) =>
  call('get_download_link', 900000)({ orderCode, bookId }).then(r => r.data)

export const PRODUCT_ID = 'pyq-pack-399'   // only product on sale (2026-12-18)
export const SET_ID = 'en-ml-set-2026'   // ₹299 English & Malayalam set (2026-12-01)

// Store on the Home page: false = "coming soon" for everyone without a purchase (members with a gift
// or paid order still see "My PDF"). Flip to true once Razorpay live keys are in (2026-12-01).
// 2026-12-23: closed while the new, bigger topic-wise edition is prepared. To reopen, also set the
// product's "on_sale" to true in functions/products.json, restore public/pricing.html and deploy the functions.
export const STORE_OPEN = false

// Inside the Android (Play Store) app we don't sell anything: Google Play requires its own
// billing for digital goods. Detection lives in platform.js.
export { isAndroidApp } from './platform'

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true)
  return new Promise(resolve => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => resolve(true)
    s.onerror = () => resolve(false)
    document.body.appendChild(s)
  })
}

// Firebase callable errors -> a sentence we can show.
export function errorText(e) {
  const m = e?.message || ''
  if (e?.code === 'functions/deadline-exceeded') return 'This is taking longer than usual. Please try again in a minute.'
  if (e?.code === 'functions/internal' || !m || m === 'internal') return 'Something went wrong. Please try again.'
  return m
}

export { POLICY_LINKS, policyLinks } from './policyLinks'
