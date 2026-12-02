// Is this page running inside the HOW COME? Play Store app (Android WebView)?
// Inside the app nothing is sold, priced or linked to a payment page: Google Play
// requires its own billing for digital goods.
//  - App 2.9+ adds "HowComeApp/<version>" to its user agent: the reliable signal.
//  - Older app versions (2.8 and before) only show the generic WebView marker "; wv)".
//    Instagram / Facebook / LinkedIn / Line in-app browsers also carry "; wv)", but they
//    are normal web visitors who may buy, so they are excluded by name.
//    Once almost everyone is on 2.9+, the fallback can be dropped.
const IN_APP_BROWSERS = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|LinkedInApp|Line\/|Snapchat|Twitter|musical_ly|Pinterest/i

export function isAndroidApp() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/HowComeApp\//.test(ua)) return true
  return /; wv\)/.test(ua) && !IN_APP_BROWSERS.test(ua)
}
