// Sign-up checks used by Register.jsx.

// Temporary ("disposable") email services. Add new ones here, lowercase, without the @.
const TEMP_EMAIL_DOMAINS = new Set([
  'rqpfk.com', // seen on a sign-up, 29 Dec 2026
  '10minutemail.com', '10minutemail.net', '1secmail.com', '1secmail.net', '1secmail.org',
  '20minutemail.com', 'burnermail.io', 'discard.email', 'discardmail.com', 'dispostable.com',
  'emailondeck.com', 'fakeinbox.com', 'fakemail.net', 'getairmail.com', 'getnada.com',
  'grr.la', 'guerrillamail.biz', 'guerrillamail.com', 'guerrillamail.de', 'guerrillamail.info',
  'guerrillamail.net', 'guerrillamail.org', 'guerrillamailblock.com', 'inboxkitten.com',
  'mail-temp.com', 'mailcatch.com', 'maildrop.cc', 'mailinator.com', 'mailinator.net',
  'mailnesia.com', 'mailnull.com', 'mailsac.com', 'minutemail.com', 'moakt.com', 'mohmal.com',
  'mytemp.email', 'mytrashmail.com', 'nada.email', 'sharklasers.com', 'spam4.me',
  'spambox.us', 'spamgourmet.com', 'temp-mail.io', 'temp-mail.org', 'tempail.com',
  'tempinbox.com', 'tempmail.com', 'tempmail.net', 'tempmail.plus', 'tempmailo.com',
  'tempr.email', 'throwawaymail.com', 'trashmail.com', 'trashmail.de', 'trashmail.net',
  'trbvm.com', 'yopmail.com', 'yopmail.fr', 'yopmail.net',
])

/** True for a listed temporary email domain or any subdomain of one. */
export function isTempEmail(email) {
  const parts = email.trim().toLowerCase().split('@').pop().split('.')
  return parts.some((_, i) => TEMP_EMAIL_DOMAINS.has(parts.slice(i).join('.')))
}

/** Returns the 10-digit Indian mobile number (a +91 / 91 / 0 prefix is fine), or '' if invalid. */
export function cleanMobile(value) {
  const m = value.replace(/[\s()-]/g, '').match(/^(?:\+?91|0)?([6-9]\d{9})$/)
  return m ? m[1] : ''
}
