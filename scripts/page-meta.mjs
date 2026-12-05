// After `vite build`: give /store its own link-preview tags (title, description, image),
// so a howcome.in/store link shared on WhatsApp / Telegram / Google shows the PYQ books.
// Writes dist/store/index.html = the normal app page with different <head> tags; the app
// itself loads exactly as before. Inside the Play Store app the store page still shows
// no prices (Store.jsx checks isAndroidApp); these tags are never displayed on screen.
// (2026-12-03)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const products = JSON.parse(readFileSync(new URL('../functions/products.json', import.meta.url), 'utf8'))
const html = readFileSync('dist/index.html', 'utf8')
const full = products['pyq-pack-2026']
const price = id => products[id] ? `₹${products[id].price}` : null

function page(path, { title, desc, image }) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  const url = `https://howcome.in${path}`
  let out = html
  const set = (re, val) => {
    if (!re.test(out)) throw new Error(`page-meta: tag not found ${re}`)
    out = out.replace(re, val)
  }
  set(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
  set(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(desc)}" />`)
  set(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`)
  set(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`)
  set(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(title)}" />`)
  set(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(desc)}" />`)
  set(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="https://howcome.in${image}" />`)
  set(/<meta name="twitter:image" content="[^"]*" \/>/, `<meta name="twitter:image" content="https://howcome.in${image}" />`)
  mkdirSync(`dist${path}`, { recursive: true })
  writeFileSync(`dist${path}/index.html`, out)
  console.log('page-meta: wrote', `dist${path}/index.html`)
}

const prices = [
  `Full pack (${full.books.length} books) ${price('pyq-pack-2026')}`,
  price('papers-plus1-2026') && `Full papers + 1 topic book ${price('papers-plus1-2026')}`,
  price('en-ml-set-2026') && `English & Malayalam ${price('en-ml-set-2026')}`,
  price('en-set-2026') && `English or Malayalam only ${price('en-set-2026')}`,
  price('ldtypist-gk-2026') && `LD Typist GK ${price('ldtypist-gk-2026')}`,
].filter(Boolean).join(' · ')

page('/store', {
  title: 'Kerala PSC PYQ Books 2020–2026 – Full papers + topic-wise | HOW COME?',
  desc: `Real Kerala PSC questions from 2020 to 2026, paper-wise and topic-wise for all subjects, with the final answer keys marked. ${prices}. Personal PDF copies, delivered in minutes.`,
  image: '/og-store.png',
})
