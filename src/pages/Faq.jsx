import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PolicyLinks } from './Store'
import { isAndroidApp } from '../utils/platform'
import { STORE_OPEN } from '../utils/shop'

/* FAQ about the free HOW COME? app and the paid PYQ books (2026-12-01).
   Each item: q/a in English, qm/am in Malayalam. Answers may contain simple JSX. */
const SECTIONS = [
  {
    title: 'The free HOW COME? app', titleMl: 'സൗജന്യ HOW COME? ആപ്പ്',
    items: [
      {
        q: 'What is HOW COME?',
        a: <>A Kerala PSC preparation app built around real PSC questions. You get English questions from past PSC papers with clear explanations in Malayalam, topic-wise practice, quizzes, daily mock tests, full-paper practice (Full 100) and an exam calendar.</>,
        qm: 'HOW COME? എന്താണ്?',
        am: <>യഥാർത്ഥ PSC ചോദ്യങ്ങളെ അടിസ്ഥാനമാക്കിയുള്ള ഒരു Kerala PSC preparation ആപ്പ്. പഴയ PSC പേപ്പറുകളിലെ English ചോദ്യങ്ങൾ മലയാളത്തിൽ വിശദീകരണത്തോടെ, topic-wise practice, quiz, ദിവസവുമുള്ള mock test, full paper practice (Full 100), exam calendar എന്നിവ ഇതിൽ ഉണ്ട്.</>,
      },
      {
        q: 'Is the app really free?',
        a: <>Yes. Practice questions, explanations, mock tests and the exam calendar are currently free. You only need a free HOW COME? account. The only paid items are the optional PYQ PDF books below.</>,
        aApp: <>Yes. Practice questions, explanations, mock tests and the exam calendar are currently free. You only need a free HOW COME? account.</>,
        qm: 'ആപ്പ് ശരിക്കും free ആണോ?',
        am: <>അതെ. Practice ചോദ്യങ്ങൾ, വിശദീകരണങ്ങൾ, mock test, exam calendar എന്നിവയെല്ലാം ഇപ്പോൾ free ആണ്. ഒരു free HOW COME? account മാത്രം മതി. താഴെ പറയുന്ന PYQ PDF books മാത്രമാണ് പണം നൽകി വാങ്ങേണ്ടത് (അത് നിർബന്ധമില്ല).</>,
        amApp: <>അതെ. Practice ചോദ്യങ്ങൾ, വിശദീകരണങ്ങൾ, mock test, exam calendar എന്നിവയെല്ലാം ഇപ്പോൾ free ആണ്. ഒരു free HOW COME? account മാത്രം മതി.</>,
      },
      {
        q: 'Where can I use it?',
        a: <>On <b>howcome.in</b> in any browser (phone or computer), and in the <b>HOW COME? Android app</b> on <a href="https://play.google.com/store/apps/details?id=com.howcome.psc" target="_blank" rel="noopener noreferrer">Google Play</a>. Your progress is the same on both when you sign in with the same account.</>,
        qm: 'എവിടെയൊക്കെ ഉപയോഗിക്കാം?',
        am: <>ഏത് browser-ലും <b>howcome.in</b> തുറന്ന് (ഫോണിലോ കമ്പ്യൂട്ടറിലോ), കൂടാതെ <a href="https://play.google.com/store/apps/details?id=com.howcome.psc" target="_blank" rel="noopener noreferrer">Google Play</a>-യിലെ <b>HOW COME? Android app</b>-ലും. ഒരേ account-ൽ login ചെയ്താൽ രണ്ടിടത്തും നിങ്ങളുടെ progress ഒന്നുതന്നെയായിരിക്കും.</>,
      },
      {
        q: 'Are the questions and answers reliable?',
        a: <>Every question is from a real Kerala PSC question paper, and the correct answer follows PSC's official <b>Final Answer Key</b> – not a guess or a provisional key.</>,
        qm: 'ചോദ്യങ്ങളും ഉത്തരങ്ങളും വിശ്വസിക്കാമോ?',
        am: <>എല്ലാ ചോദ്യങ്ങളും യഥാർത്ഥ Kerala PSC ചോദ്യപേപ്പറുകളിൽ നിന്നുള്ളതാണ്. ശരിയുത്തരം PSC-യുടെ ഔദ്യോഗിക <b>Final Answer Key</b> അനുസരിച്ചാണ് – ഊഹമോ provisional key-യോ അല്ല.</>,
      },
      {
        q: "I didn't get the confirmation or password email.",
        a: <>Check your <b>Spam</b> and <b>Promotions</b> folders. The email comes from <b>noreply@how-come-80e31.firebaseapp.com</b>. Still nothing after 10 minutes? Ask for it again, or email us.</>,
        qm: 'Confirmation / password ഇമെയിൽ കിട്ടിയില്ല.',
        am: <><b>Spam</b>, <b>Promotions</b> ഫോൾഡറുകൾ നോക്കുക. ഇമെയിൽ വരുന്നത് <b>noreply@how-come-80e31.firebaseapp.com</b> എന്ന വിലാസത്തിൽ നിന്നാണ്. 10 മിനിറ്റ് കഴിഞ്ഞിട്ടും കിട്ടിയില്ലെങ്കിൽ വീണ്ടും request ചെയ്യുക, അല്ലെങ്കിൽ ഞങ്ങൾക്ക് ഇമെയിൽ അയയ്ക്കുക.</>,
      },
    ],
  },
  {
    title: 'PYQ books (PDF)', titleMl: 'PYQ books (PDF)',
    webOnly: true,   // prices + buying: never shown inside the Play Store app
    items: [
      {
        q: 'What are the HOW COME? PYQ books?',
        a: <>PDF books of real Kerala PSC previous-year questions from <b>2017 to 2026</b> (Current Affairs: 2024 to 2026), arranged <b>topic-wise</b> (questions on the same topic together), with the correct answer from the Final Answer Key marked in the right margin.</>,
        qm: 'HOW COME? PYQ books എന്താണ്?',
        am: <><b>2017 മുതൽ 2026 വരെ</b>യുള്ള (Current Affairs: 2024–2026) യഥാർത്ഥ Kerala PSC ചോദ്യങ്ങൾ <b>topic-wise</b> (ഒരേ topic-ലെ ചോദ്യങ്ങൾ ഒരുമിച്ച്) ആയി ക്രമീകരിച്ച PDF books. Final Answer Key പ്രകാരമുള്ള ശരിയുത്തരം വലതുവശത്തെ margin-ൽ mark ചെയ്തിട്ടുണ്ട്.</>,
      },
      {
        openOnly: true,   // shown only while the store is open
        q: 'What is in the Topic-wise PYQ Pack (₹399)?',
        a: <><b>41 PDF books, about 8,400 pages:</b> <b>21 topic-wise books in Malayalam medium</b> (History, Geography, Constitution, Science, Maths, English, Malayalam, Current Affairs and more), <b>19 English-medium companion books</b>, and an <b>SI of Police – Special Topics</b> book. The full question papers are not included.</>,
        qm: 'Topic-wise PYQ Pack (₹399)-ൽ എന്തൊക്കെയുണ്ട്?',
        am: <><b>41 PDF books, ഏകദേശം 8,400 പേജുകൾ:</b> <b>Malayalam medium-ൽ 21 topic-wise books</b> (History, Geography, Constitution, Science, Maths, English, Malayalam, Current Affairs തുടങ്ങിയവ), <b>19 English-medium books</b>, <b>SI of Police – Special Topics</b> book. Full question papers ഇതിൽ ഇല്ല.</>,
      },
      {
        q: 'Are the answers marked correctly?',
        a: <>Answers follow PSC's official <b>Final Answer Key</b>. Papers are added only after PSC releases the final key. Questions PSC cancelled are marked with a red <b>X</b>, so you never learn a wrong "answer".</>,
        qm: 'ഉത്തരങ്ങൾ ശരിയായാണോ mark ചെയ്തിരിക്കുന്നത്?',
        am: <>ഉത്തരങ്ങൾ PSC-യുടെ ഔദ്യോഗിക <b>Final Answer Key</b> പ്രകാരമാണ്. Final key പുറത്തിറങ്ങിയ ശേഷമേ പേപ്പറുകൾ ചേർക്കാറുള്ളൂ. PSC റദ്ദാക്കിയ ചോദ്യങ്ങൾക്ക് ചുവന്ന <b>X</b> mark ഉണ്ട്.</>,
      },
      {
        q: 'Are the English-medium books translated?',
        a: <>No. English-medium books are built only from the <b>English-medium question papers released by PSC</b>. Malayalam-medium papers are not translated, so every question is exactly as PSC printed it.</>,
        qm: 'English-medium books translate ചെയ്തതാണോ?',
        am: <>അല്ല. PSC പുറത്തിറക്കിയ <b>English-medium ചോദ്യപേപ്പറുകളിൽ നിന്ന് മാത്രമാണ്</b> English-medium books. Malayalam-medium പേപ്പറുകൾ translate ചെയ്തിട്ടില്ല – എല്ലാ ചോദ്യവും PSC അച്ചടിച്ചതുപോലെ തന്നെ.</>,
      },
      {
        openOnly: true,
        q: 'How do I buy?',
        a: <>Open <b>howcome.in/store</b> in a browser, sign in, confirm your email, type your name and pay through <b>Razorpay</b> (UPI, card, net banking or wallet). Buying is not available inside the Android app because of Google Play's rules – buy on the website, then download anywhere.</>,
        qm: 'എങ്ങനെ വാങ്ങാം?',
        am: <>Browser-ൽ <b>howcome.in/store</b> തുറന്ന് sign in ചെയ്യുക, ഇമെയിൽ confirm ചെയ്യുക, പേര് നൽകി <b>Razorpay</b> വഴി (UPI, card, net banking, wallet) പണം അടയ്ക്കുക. Google Play നിയമങ്ങൾ കാരണം Android app-നുള്ളിൽ വാങ്ങാൻ കഴിയില്ല – website-ൽ വാങ്ങി എവിടെയും download ചെയ്യാം.</>,
      },
      {
        q: 'How do I get my PDFs after paying?',
        a: <>Go to <b>My PDF</b> (from the Home page). Tap <b>"Get your PDF on WhatsApp"</b> and press Send – this confirms your phone number. Your books unlock in seconds and you can download them any time, on any device, by signing in again.</>,
        qm: 'പണം അടച്ച ശേഷം PDF എങ്ങനെ കിട്ടും?',
        am: <>Home page-ൽ നിന്ന് <b>My PDF</b> തുറക്കുക. <b>"Get your PDF on WhatsApp"</b> ടാപ്പ് ചെയ്ത് Send അമർത്തുക – ഇത് നിങ്ങളുടെ ഫോൺ നമ്പർ confirm ചെയ്യും. നിമിഷങ്ങൾക്കുള്ളിൽ books unlock ആകും. പിന്നീട് ഏത് device-ലും login ചെയ്ത് എപ്പോൾ വേണമെങ്കിലും download ചെയ്യാം.</>,
      },
      {
        q: 'Why are my name, email and phone number printed on the books?',
        a: <>Each copy is made personally for you. The details on every page protect the books from being shared or resold – a shared copy is traced back to the buyer. Please don't forward your files.</>,
        qm: 'എന്തുകൊണ്ടാണ് എന്റെ പേരും ഇമെയിലും ഫോൺ നമ്പറും books-ൽ ഉള്ളത്?',
        am: <>ഓരോ കോപ്പിയും നിങ്ങൾക്കായി മാത്രം തയ്യാറാക്കുന്നതാണ്. എല്ലാ പേജിലുമുള്ള ഈ വിവരങ്ങൾ books share ചെയ്യുന്നതും വിൽക്കുന്നതും തടയുന്നു – share ചെയ്യപ്പെട്ട കോപ്പി വാങ്ങിയ ആളിലേക്ക് trace ചെയ്യാം. ദയവായി files ആർക്കും forward ചെയ്യരുത്.</>,
      },
      {
        q: 'Can I print the books or read them on my phone?',
        a: <>Yes. They open in any PDF reader on phone or computer, and you may print and highlight them for your own study. Some books are large (up to about 30 MB) – download them on Wi-Fi if you can.</>,
        qm: 'Books print ചെയ്യാമോ? ഫോണിൽ വായിക്കാമോ?',
        am: <>ചെയ്യാം. ഫോണിലോ കമ്പ്യൂട്ടറിലോ ഏത് PDF reader-ലും തുറക്കാം. സ്വന്തം പഠനത്തിനായി print ചെയ്യാനും highlight ചെയ്യാനും കഴിയും. ചില books വലുതാണ് (ഏകദേശം 30 MB വരെ) – കഴിയുമെങ്കിൽ Wi-Fi-ൽ download ചെയ്യുക.</>,
      },
      {
        q: "Money was debited but nothing shows in My PDF.",
        a: <>Wait a few minutes and refresh – payments are confirmed automatically. If it still doesn't appear, email <a href="mailto:howcomepsc@hotmail.com">howcomepsc@hotmail.com</a> with your order code (like HC-12345). If we can't fix it within 72 hours, you get a full refund.</>,
        qm: 'പണം പോയി, പക്ഷേ My PDF-ൽ ഒന്നും കാണുന്നില്ല.',
        am: <>കുറച്ച് മിനിറ്റ് കാത്തിരുന്ന് refresh ചെയ്യുക – payment സ്വയം confirm ആകും. എന്നിട്ടും കാണുന്നില്ലെങ്കിൽ order code (ഉദാ: HC-12345) സഹിതം <a href="mailto:howcomepsc@hotmail.com">howcomepsc@hotmail.com</a>-ലേക്ക് ഇമെയിൽ ചെയ്യുക. 72 മണിക്കൂറിനുള്ളിൽ പരിഹരിക്കാൻ കഴിഞ്ഞില്ലെങ്കിൽ മുഴുവൻ തുകയും തിരികെ നൽകും.</>,
      },
      {
        q: 'Can I get a refund?',
        a: <>Because every copy is personalised, orders can't be cancelled after payment. You get a full refund if the payment went through but the books never reached you, you were charged twice, or a file is damaged and we can't replace it within 72 hours. See the <a href="/refund-policy.html" target="_blank" rel="noopener noreferrer">Refund Policy</a>.</>,
        qm: 'Refund കിട്ടുമോ?',
        am: <>ഓരോ കോപ്പിയും വ്യക്തിഗതമായതിനാൽ പണം അടച്ച ശേഷം order cancel ചെയ്യാൻ കഴിയില്ല. പണം അടച്ചിട്ടും books ലഭിക്കാതിരിക്കുക, രണ്ടുതവണ പണം പോകുക, file കേടായിരിക്കുകയും 72 മണിക്കൂറിനുള്ളിൽ മാറ്റിത്തരാൻ കഴിയാതിരിക്കുകയും ചെയ്താൽ മുഴുവൻ തുകയും തിരികെ ലഭിക്കും. വിശദമായി <a href="/refund-policy.html" target="_blank" rel="noopener noreferrer">Refund Policy</a> കാണുക.</>,
      },
    ],
  },
  {
    title: 'Help', titleMl: 'സഹായം',
    items: [
      {
        q: 'How can I contact you?',
        a: <>Email <a href="mailto:howcomepsc@hotmail.com">howcomepsc@hotmail.com</a>, message us on <a href="https://t.me/howcomepsc" target="_blank" rel="noopener noreferrer">Telegram (t.me/howcomepsc)</a>, or see the <a href="/contact-us.html" target="_blank" rel="noopener noreferrer">Contact page</a>. We reply within 2 working days.</>,
        qm: 'ബന്ധപ്പെടാൻ എന്ത് ചെയ്യണം?',
        am: <><a href="mailto:howcomepsc@hotmail.com">howcomepsc@hotmail.com</a>-ലേക്ക് ഇമെയിൽ ചെയ്യുക, <a href="https://t.me/howcomepsc" target="_blank" rel="noopener noreferrer">Telegram (t.me/howcomepsc)</a>-ൽ message ചെയ്യുക, അല്ലെങ്കിൽ <a href="/contact-us.html" target="_blank" rel="noopener noreferrer">Contact page</a> കാണുക. 2 പ്രവൃത്തി ദിവസത്തിനുള്ളിൽ മറുപടി നൽകും.</>,
      },
    ],
  },
]

function Item({ it, ml, app }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-start justify-between gap-3 py-3 text-left">
        <span className="text-sm font-semibold leading-snug">{ml ? it.qm : it.q}</span>
        <span className="shrink-0 text-lg leading-none" style={{ color: 'var(--accent)' }}>{open ? '−' : '+'}</span>
      </button>
      {open && <div className="faq-a text-sm pb-4 leading-relaxed" style={{ color: 'var(--text2)' }}>{app ? (ml ? it.amApp || it.am : it.aApp || it.a) : (ml ? it.am : it.a)}</div>}
    </div>
  )
}

export default function Faq() {
  const [ml, setMl] = useState(false)
  const app = isAndroidApp()
  return (
    <div className="max-w-xl mx-auto px-4 py-6">
      <style>{'.faq-a a{color:var(--accent);text-decoration:underline}'}</style>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="font-bold text-xl">{ml ? 'സാധാരണ ചോദ്യങ്ങൾ (FAQ)' : 'Frequently asked questions'}</h1>
        <div className="flex rounded-full p-0.5 text-xs font-semibold shrink-0" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          {[['English', false], ['മലയാളം', true]].map(([t, v]) => (
            <button key={t} onClick={() => setMl(v)} className="px-3 py-1.5 rounded-full"
              style={{ background: ml === v ? 'var(--accent)' : 'transparent', color: ml === v ? 'var(--accent-text)' : 'var(--text2)' }}>{t}</button>
          ))}
        </div>
      </div>
      {SECTIONS.filter(s => !(app && s.webOnly)).map(s => (
        <div key={s.title} className="card rounded-2xl px-5 pt-4 pb-1 mb-4">
          <div className="text-xs font-semibold tracking-wide mb-1" style={{ color: 'var(--accent)' }}>{(ml ? s.titleMl : s.title).toUpperCase()}</div>
          {s.items.filter(it => STORE_OPEN || !it.openOnly).map(it => <Item key={it.q} it={it} ml={ml} app={app} />)}
        </div>
      ))}
      <div className="card rounded-2xl p-5 text-center text-sm">
        <div className="mb-3" style={{ color: 'var(--text2)' }}>{ml ? 'ഇനിയും സംശയമുണ്ടോ?' : 'Still have a question?'}</div>
        <a href="https://t.me/howcomepsc" target="_blank" rel="noopener noreferrer" className="inline-block px-5 py-2.5 rounded-xl font-semibold"
          style={{ background: 'var(--accent)', color: 'var(--accent-text)', textDecoration: 'none' }}>
          {ml ? 'Telegram-ൽ ചോദിക്കൂ' : 'Ask us on Telegram'}
        </a>
        <div className="mt-3"><Link to="/" style={{ color: 'var(--accent)' }}>{ml ? '← Home-ലേക്ക്' : '← Back to Home'}</Link></div>
      </div>
      <PolicyLinks />
    </div>
  )
}
