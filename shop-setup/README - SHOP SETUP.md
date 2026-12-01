# HOW COME? automatic PDF shop — setup guide

After this one-time setup, every sale runs on its own:
**pay on howcome.in/store → tap "Get your PDF on WhatsApp" → download personal copies from My Purchases.**
Nothing runs on your laptop. The laptop is only needed for the setup below and for future updates.

Keep your **Notepad file with the keys** open. You paste keys only into the black setup window,
never into a chat.

---

## A. Before you start (once, ~15 min)

1. **Firebase on Blaze**: console.firebase.google.com → How Come → bottom-left **Upgrade** → Blaze.
   Then **Usage and billing → Details & settings → Budget alerts**: set a ₹100 alert.
2. **Turn on Storage**: Firebase console → **Build → Storage → Get started** →
   "Start in **production mode**" → location: keep the default → Done.
3. **Email confirmation emails**: nothing to do. Firebase sends them from `noreply@how-come-80e31.firebaseapp.com`.
4. Install on the laptop (skip what you already have):
   - **Node.js LTS**: https://nodejs.org/en/download
   - **Python 3.12**: https://www.python.org/downloads/. On the first installer screen, **tick "Add python.exe to PATH"**.

## B. Setup (once)

Double-click **`1 SETUP SHOP (once).bat`**:
1. A browser opens. Sign in to Firebase with the Google account that owns How Come.
2. It asks for two **settings**, which are not secret:
   - Razorpay **Key ID** (`rzp_test_…` for now)
   - WhatsApp **Phone number ID** (Meta → WhatsApp → **API Setup**, under the number)
   It then prints a **VERIFY TOKEN**. Copy it into your Notepad; you need it in step D.
3. It asks for four **secrets**, one at a time. Paste each one and press Enter. Nothing shows while you paste; that's normal.
   - Razorpay **Key Secret**
   - Razorpay **Webhook secret**: make up a long password and save it in Notepad. You type the same one in step C.
   - WhatsApp **permanent token** (starts with `EAA…`)
   - Meta **App secret**: developers.facebook.com → How Come messages → **App settings → Basic → App secret → Show**

## C. Deploy the server

Double-click **`2 DEPLOY SHOP.bat`**. The first deploy takes 5–10 minutes.
At the end it prints two addresses:

- Razorpay: `https://asia-south1-how-come-80e31.cloudfunctions.net/razorpay_webhook`
- WhatsApp: `https://asia-south1-how-come-80e31.cloudfunctions.net/whatsapp_webhook`

**Razorpay webhook** (dashboard.razorpay.com, in **Test mode** first): **Accounts & Settings → Webhooks → + Add New Webhook**
- Webhook URL: the Razorpay address above
- Secret: the webhook secret from step B
- Events: tick **payment.authorized, payment.captured, order.paid, refund.processed** → Create

## D. Connect WhatsApp

developers.facebook.com → **How Come messages → WhatsApp → Configuration → Webhook → Edit**
- Callback URL: the WhatsApp address above
- Verify token: the VERIFY TOKEN from step B → **Verify and save**
- Under **Webhook fields**, click **Subscribe** next to **messages**.

Then **publish the Meta app** so real customers' messages reach us:
**App settings → Basic** → Privacy Policy URL `https://howcome.in/privacy-policy.html`,
Terms URL `https://howcome.in/terms-and-conditions.html`, category Education → Save →
top bar **App mode: Development → Live**.

## E. Upload the books (once, and again whenever a book changes)

Double-click **`3 UPLOAD BOOKS.bat`**. It uploads the 40 books from
`C:\CORNER STONE\COMBINED PDF\FULL PAPERS- 699` (~490 MB) into a **private** Storage folder.
Run it again after you update a book; it only uploads books that changed.

## F. Test with Razorpay test mode (no real money)

1. Open **https://howcome.in/store** and sign in.
2. Confirm your email (Store asks once).
3. Pay. In the test checkout choose **UPI → success@razorpay**, or card `4111 1111 1111 1111`, any future date, any CVV.
4. On My Purchases tap **Get your PDF on WhatsApp** and press Send in WhatsApp.
   Within a few seconds you get a reply, and the books unlock.
5. Download a small book and the thank-you letter, then the Full Papers book (that one takes 1–2 minutes).

## G. Go live

1. When Razorpay shows **Live mode** keys: Razorpay → **Live mode → Accounts & Settings → API Keys → Generate**.
   Run **`1 SETUP SHOP (once).bat`** again with the `rzp_live_…` Key ID and the live Key Secret, then
   **`2 DEPLOY SHOP.bat`**.
2. Add the **same webhook again in Live mode** (step C). Test and live webhooks are separate.
3. Optional real-money test: **`TEST PRICE Rs 1 ON.bat`**, buy once for ₹1, then
   **`TEST PRICE OFF (real prices).bat`**. **Don't forget the second one.**
4. Open the Store on the Home page: in `src/utils/shop.js` set `STORE_OPEN = true`, then push (the Home card changes from "Coming soon" to "View →").
5. Share **howcome.in/store** on Telegram.

## Good to know

- **Each sale**: Razorpay keeps its fee. Firebase costs stay near ₹0 at this volume. Book downloads count
  toward Storage download traffic; about 0.5 GB per buyer who downloads everything.
- **Android app**: the Store is hidden inside the Play Store app, because Google Play requires its own billing
  for digital goods. My Purchases still works there.
- **Stamped copies** are deleted from the server after 2 days and remade automatically when the buyer downloads again.
- **Leak tracing**: every page has the hidden `HCID HC-12345 <fingerprint>` marker. The order code leads
  to the buyer in Firebase → Firestore → `orders`.


## Products (2026-12-01)
- `functions/products.json` holds every product. Each has a `folder` in `COMBINED PDF` with its master PDFs:
  - `pyq-pack-2026` ₹699 (40 books) → `FULL PAPERS- 699`
  - `en-ml-set-2026` ₹299 (3 books: English & Malayalam paper-wise, English topic-wise, Malayalam topic-wise) → `EN-ML SET- 299`.
    No update promise. `upgrade_to` the full pack: set owners pay only the difference (₹400) in the Store.
- The full pack `includes` the set, so full-pack owners can't buy the set by mistake.
- Shared books: the set's English and Malayalam topic-wise books have `"master": "pyq-pack-2026/<file>"`, so they are stamped from the pack's uploaded copy (uploaded once). Update them in `FULL PAPERS- 699` only.
- After changing a book: replace it in the product folder, update `bytes`/`pages` in products.json, run `3 UPLOAD BOOKS.bat`, then `2 DEPLOY SHOP.bat`.
- FAQ page: `src/pages/Faq.jsx` (English + Malayalam), route /faq, linked in the footers.
