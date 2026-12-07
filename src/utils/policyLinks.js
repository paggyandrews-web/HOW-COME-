// Website policy pages (required by Razorpay and Meta). Shown in the Home and Profile footers.
import { isAndroidApp } from './platform'
export const POLICY_LINKS = [
  ['Terms', '/terms-and-conditions.html'],
  ['Privacy', '/privacy-policy.html'],
  ['Refunds & Cancellations', '/refund-policy.html'],
  ['Delivery', '/shipping-policy.html'],
  ['Pricing', '/pricing.html'],
  ['Contact', '/contact-us.html'],
  ['FAQ', '/faq'],
]

// Pages that show prices or the buying process. Hidden inside the Play Store app,
// where nothing may be sold or priced (Google Play Payments policy).
const WEB_ONLY = ['/terms-and-conditions.html', '/refund-policy.html', '/shipping-policy.html', '/pricing.html']

export function policyLinks() {
  if (!isAndroidApp()) return POLICY_LINKS
  // In the app, Terms opens a price-free version (no payment section) so users still see the content rules.
  return [['Terms', '/app-terms.html'], ...POLICY_LINKS.filter(([, h]) => !WEB_ONLY.includes(h))]
}
