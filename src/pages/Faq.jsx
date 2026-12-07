import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PolicyLinks } from './Store'
import { isAndroidApp } from '../utils/platform'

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
        a: <>PDF books of real Kerala PSC previous-year questions from <b>2020 to 2026</b>, arranged <b>paper-wise</b> (full papers in exam order) and <b>topic-wise</b> (questions on the same topic together), with the correct answer from the Final Answer Key marked in the right margin.</>,
        qm: 'HOW COME? PYQ books എന്താണ്?',
        am: <><b>2020 മുതൽ 2026 വരെ</b>യുള്ള യഥാർത്ഥ Kerala PSC ചോദ്യങ്ങൾ <b>paper-wise</b> (പരീക്ഷാക്രമത്തിൽ മുഴുവൻ പേപ്പറുകൾ) ആയും <b>topic-wise</b> (ഒരേ topic-ലെ ചോദ്യങ്ങൾ ഒരുമിച്ച്) ആയും ക്രമീകരിച്ച PDF books. Final Answer Key പ്രകാരമുള്ള ശരിയുത്തരം വലതുവശത്തെ margin-ൽ mark ചെയ്തിട്ടുണ്ട്.</>,
      },
      {
        q: 'What is in the Full PYQ Pack (₹699)?',
        a: <><b>40 PDF books, about 9,100 pages:</b> the Full Question Papers 2020–2026 (all subjects, every paper in exam order), <b>21 topic-wise books in Malayalam medium</b> (History, Geography, Constitution, Science, Maths, English, Malayalam, Current Affairs and more) and <b>18 English-medium companion books</b>.</>,
        qm: 'Full PYQ Pack (₹699)-ൽ എന്തൊക്കെയുണ്ട്?',
        am: <><b>40 PDF books, ഏകദേശം 9,100 പേജുകൾ:</b> Full Question Papers 2020–2026 (എല്ലാ വിഷയങ്ങളും, പരീക്ഷാക്രമത്തിൽ), <b>Malayalam medium-ൽ 21 topic-wise books</b> (History, Geography, Constitution, Science, Maths, English, Malayalam, Current Affairs തുടങ്ങിയവ), കൂടാതെ <b>18 English-medium books</b>.</>,
      },
      {
        q: 'What is in Full Papers + 1 Topic-wise Book (₹349)?',
        a: <>The <b>Full Question Papers 2020–2026</b> (all subjects, every paper in exam order, about 4,400 pages, final answer keys marked) plus <b>one topic-wise PYQ book of your choice</b> – any subject except English and Malayalam (those come as the ₹199 sets), Malayalam or English medium. You choose the book in the Store before paying, and it can't be changed later.</>,
        qm: 'Full Papers + 1 Topic-wise Book (₹349)-ൽ എന്തൊക്കെയുണ്ട്?',
        am: <><b>Full Question Papers 2020–2026</b> (എല്ലാ വിഷയങ്ങളും, പരീക്ഷാക്രമത്തിൽ, ഏകദേശം 4,400 പേജ്, final answer key mark ചെയ്തത്), കൂടാതെ <b>നിങ്ങൾ തിരഞ്ഞെടുക്കുന്ന ഒരു topic-wise PYQ book</b> – English, Malayalam ഒഴികെ ഏത് വിഷയവും (അവ ₹199 set-ആയി ലഭ്യമാണ്), Malayalam അല്ലെങ്കിൽ English medium. Pay ചെയ്യുന്നതിന് മുൻപ് Store-ൽ book തിരഞ്ഞെടുക്കണം; പിന്നീട് മാറ്റാൻ കഴിയില്ല.</>,
      },
      {
        q: 'What is in the English & Malayalam Set (₹299)?',
        a: <>3 PDF books covering only <b>General English</b> and <b>Malayalam (Regional Language)</b>: the English &amp; Malayalam questions of every paper 2020–2026 (paper-wise, 549 pages), the English topic-wise book (332 pages) and the Malayalam topic-wise book (250 pages).</>,
        qm: 'English & Malayalam Set (₹299)-ൽ എന്തൊക്കെയുണ്ട്?',
        am: <><b>General English</b>, <b>Malayalam (Regional Language)</b> എന്നീ വിഷയങ്ങൾ മാത്രമുള്ള 3 PDF books: 2020–2026 വരെയുള്ള എല്ലാ പേപ്പറുകളിലെയും English &amp; Malayalam ചോദ്യങ്ങൾ (paper-wise, 549 പേജ്), English topic-wise book (332 പേജ്), Malayalam topic-wise book (250 പേജ്).</>,
      },
      {
        q: 'What is in the English only and Malayalam only sets (₹199 each)?',
        a: <>2 PDF books each. <b>English only:</b> the General English questions of every paper 2020–2026 (paper-wise, 416 pages) and the English topic-wise book (332 pages). <b>Malayalam only:</b> the Malayalam (Regional Language) questions of every paper 2020–2026 (paper-wise, 397 pages) and the Malayalam topic-wise book (250 pages).</>,
        qm: 'English only, Malayalam only sets (₹199 വീതം)-ൽ എന്തൊക്കെയുണ്ട്?',
        am: <>ഓരോന്നിലും 2 PDF books. <b>English only:</b> 2020–2026 വരെയുള്ള എല്ലാ പേപ്പറുകളിലെയും General English ചോദ്യങ്ങൾ (paper-wise, 416 പേജ്), English topic-wise book (332 പേജ്). <b>Malayalam only:</b> എല്ലാ പേപ്പറുകളിലെയും Malayalam (Regional Language) ചോദ്യങ്ങൾ (paper-wise, 397 പേജ്), Malayalam topic-wise book (250 പേജ്).</>,
      },
      {
        q: 'Which one should I buy?',
        a: <>If you are preparing for all subjects, take the <b>Full PYQ Pack</b> – it already contains everything in the set. If you only want to strengthen English and Malayalam, the <b>₹299 set</b> is enough, and if you need just one of them, take the <b>₹199 English only</b> or <b>Malayalam only</b> set. You can upgrade later and pay only the difference.</>,
        qm: 'ഏതാണ് വാങ്ങേണ്ടത്?',
        am: <>എല്ലാ വിഷയങ്ങളും പഠിക്കുന്നവർക്ക് <b>Full PYQ Pack</b> – set-ലുള്ളതെല്ലാം അതിൽ ഉണ്ട്. English-ഉം Malayalam-ഉം മാത്രം ശക്തിപ്പെടുത്തണമെങ്കിൽ <b>₹299 set</b> മതി; ഇവയിൽ ഒന്നു മാത്രം മതിയെങ്കിൽ <b>₹199</b>-ന്റെ <b>English only</b> അല്ലെങ്കിൽ <b>Malayalam only</b> set. പിന്നീട് വ്യത്യാസത്തുക മാത്രം നൽകി upgrade ചെയ്യാം.</>,
      },
      {
        q: 'Can I upgrade to a bigger set later?',
        a: <>Yes, you pay only the difference. ₹349 Full Papers + 1 owners upgrade to the full pack for <b>₹350</b>. ₹299 set owners upgrade to the full pack for <b>₹400</b>. ₹199 set owners upgrade to the English &amp; Malayalam set for <b>₹100</b> or to the full pack for <b>₹500</b>. The Upgrade button is in the Store and in My PDF.</>,
        qm: 'പിന്നീട് വലിയ set-ലേക്ക് upgrade ചെയ്യാമോ?',
        am: <>ചെയ്യാം, വ്യത്യാസത്തുക മാത്രം നൽകിയാൽ മതി. ₹349 Full Papers + 1-ൽ നിന്ന് full pack-ലേക്ക് <b>₹350</b>. ₹299 set-ൽ നിന്ന് full pack-ലേക്ക് <b>₹400</b>. ₹199 set-ൽ നിന്ന് English &amp; Malayalam set-ലേക്ക് <b>₹100</b>, full pack-ലേക്ക് <b>₹500</b>. Upgrade ബട്ടൺ Store-ലും My PDF-ലും കാണാം.</>,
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
        a: <>Yes. They open in any PDF reader on phone or computer, and you may print and highlight them for your own study. The Full Question Papers book is large (about 47 MB) – download it on Wi-Fi if you can.</>,
        qm: 'Books print ചെയ്യാമോ? ഫോണിൽ വായിക്കാമോ?',
        am: <>ചെയ്യാം. ഫോണിലോ കമ്പ്യൂട്ടറിലോ ഏത് PDF reader-ലും തുറക്കാം. സ്വന്തം പഠനത്തിനായി print ചെയ്യാനും highlight ചെയ്യാനും കഴിയും. Full Question Papers book വലുതാണ് (ഏകദേശം 47 MB) – കഴിയുമെങ്കിൽ Wi-Fi-ൽ download ചെയ്യുക.</>,
      },
      {
        q: 'Do I get updates when new papers come?',
        a: <>Only the <b>Full PYQ Pack (₹699)</b> gets the next updated edition free – after that, ₹99 per update. For the other products the next update is not free: <b>Full Papers + 1 (₹349)</b> and the <b>English &amp; Malayalam Set (₹299)</b> can be updated for <b>₹69</b> per new edition, and the <b>English only / Malayalam only sets (₹199)</b> for <b>₹49</b> per new edition. You can also upgrade to the full pack any time by paying only the difference.</>,
        qm: 'പുതിയ പേപ്പറുകൾ വരുമ്പോൾ update കിട്ടുമോ?',
        am: <><b>Full PYQ Pack (₹699)</b>-ന് മാത്രമാണ് അടുത്ത updated edition free – പിന്നീട് ഓരോ update-നും ₹99. മറ്റുള്ളവയ്ക്ക് അടുത്ത update free അല്ല: <b>Full Papers + 1 (₹349)</b>, <b>English &amp; Malayalam Set (₹299)</b> – ഓരോ പുതിയ edition-നും <b>₹69</b>; <b>English only / Malayalam only sets (₹199)</b> – ഓരോ പുതിയ edition-നും <b>₹49</b>. വ്യത്യാസത്തുക മാത്രം നൽകി എപ്പോൾ വേണമെങ്കിലും full pack-ലേക്ക് upgrade ചെയ്യാം.</>,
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
          {s.items.map(it => <Item key={it.q} it={it} ml={ml} app={app} />)}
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
