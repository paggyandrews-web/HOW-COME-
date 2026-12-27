"""Per-buyer watermarking and thank-you letter.

The page marks are the same as the HOW COME 699 delivery kit (COMBINED PDF/699 DELIVERY KIT/deliver.py),
so copies sold in the shop look exactly like copies made by hand:
  - footer line on every page: name · email · phone · order code
  - faint diagonal name + phone through the middle of every page
  - invisible "HCID <order> <fingerprint>" marker on every page + in the metadata (for leak tracing)
  - "Licensed to" band on the cover
  - locked against editing (printing, copying text and highlighting still allowed)
"""
import datetime, hashlib, os

import pymupdf

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "fonts")
FONT = os.path.join(FONTS, "NotoSansMalayalamMix-400.ttf")
LOGO = os.path.join(HERE, "assets", "logo.png")
import json
PRODUCTS_FOR_LETTER = json.load(open(os.path.join(HERE, "products.json"), encoding="utf-8"))   # upgrade prices in the letter
OWNER_PW = os.environ.get("PDF_OWNER_PASSWORD") or "HowCome#699-owner"


def fingerprint(code, email, phone):
    return hashlib.sha256(f"{code}|{email}|{phone}".encode()).hexdigest()[:10].upper()


def stamp(src, dst, b):
    """b: dict(name, email, phone, order_id, fingerprint). Returns page count."""
    doc = pymupdf.open(src)
    footer = (f"Licensed to {b['name']}  ·  {b['email']}  ·  {b['phone']}  ·  {b['order_id']}  ·  "
              "Personal use only - shared copies are traced to the buyer")
    diag = f"{b['name']}  ·  {b['phone']}"
    marker = f"HCID {b['order_id']} {b['fingerprint']}"
    ascii_only = all(ord(c) < 128 for c in footer.replace("·", "").replace("—", ""))
    fkw = dict(fontname="helv") if ascii_only else dict(fontname="noto", fontfile=FONT)
    for i, page in enumerate(doc):
        r = page.rect; w, h = r.width, r.height
        fs = 6.2
        tw = pymupdf.get_text_length(footer, fontname="helv", fontsize=fs) if ascii_only else w * 0.9
        while tw > w - 24 and fs > 4.5:
            fs -= 0.2
            tw = pymupdf.get_text_length(footer, fontname="helv", fontsize=fs) if ascii_only else tw
        page.insert_text(((w - tw) / 2, h - 3.2), footer, fontsize=fs, color=(0.35, 0.35, 0.35), fill_opacity=0.85, **fkw)
        dfs = 24
        dw = pymupdf.get_text_length(diag, fontname="helv", fontsize=dfs) if ascii_only else len(diag) * dfs * 0.55
        c = pymupdf.Point(w / 2, h / 2)
        page.insert_text(pymupdf.Point(c.x - dw / 2, c.y + dfs / 3), diag, fontsize=dfs, color=(0.5, 0.5, 0.5),
                         fill_opacity=0.10, morph=(c, pymupdf.Matrix(-35)), **fkw)
        page.insert_text((6, h / 3), marker, fontsize=2, render_mode=3, fontname="helv")
        if i == 0:
            band = pymupdf.Rect(w * 0.08, h - 46, w * 0.92, h - 16)
            page.draw_rect(band, color=None, fill=(1, 1, 1), fill_opacity=0.88, radius=0.25)
            t1 = f"Licensed to {b['name']}  ·  {b['order_id']}"
            page.insert_textbox(pymupdf.Rect(band.x0, band.y0 + 4, band.x1, band.y1), t1, fontsize=10.5,
                                align=1, color=(0.08, 0.2, 0.25), **({"fontname": "hebo"} if ascii_only else fkw))
            page.insert_textbox(pymupdf.Rect(band.x0, band.y0 + 17, band.x1, band.y1), f"{b['email']}  ·  {b['phone']}",
                                fontsize=7.5, align=1, color=(0.25, 0.3, 0.35), **fkw)
    md = doc.metadata or {}
    md.update(subject=f"Licensed to {b['name']} ({b['order_id']})", keywords=marker,
              producer="HOW COME PSC", creator="HOW COME PSC — t.me/howcomepsc")
    doc.set_metadata(md)
    perm = (pymupdf.PDF_PERM_PRINT | pymupdf.PDF_PERM_PRINT_HQ | pymupdf.PDF_PERM_COPY |
            pymupdf.PDF_PERM_ANNOTATE | pymupdf.PDF_PERM_ACCESSIBILITY)
    doc.save(dst, garbage=1, deflate=True, encryption=pymupdf.PDF_ENCRYPT_AES_256,
             owner_pw=OWNER_PW, user_pw="", permissions=perm)
    n = doc.page_count
    doc.close()
    return n


# ---------------------------------------------------------------- thank-you letter
# 2026-12-20: redrawn in the HOW COME? dictionary-book look (oxblood & ivory, Fraunces display, Noto body), to match the books.
# Old teal letter: cornerstone-app/_to_delete/stamping.before_dict_letter.py
PAPER, INK, RED, DEEP, GREEN, RULE, TINT, GREY, MUT = ("#f9f6ee", "#1c1b19", "#b8432f", "#7a2a1c", "#5f6b3a",
                                                       "#dbd2c3", "#f1eadb", "#8a8577", "#5d5a52")


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


CSS = """
@font-face {font-family: disp; src: url(Fraunces-900.ttf); font-weight: 900;}
@font-face {font-family: dsemi; src: url(Fraunces-600.ttf);}
@font-face {font-family: dit; src: url(Fraunces-400-italic.ttf); font-style: italic;}
@font-face {font-family: body; src: url(NotoSansMalayalamMix-400.ttf);}
@font-face {font-family: body; src: url(NotoSansMalayalamMix-700.ttf); font-weight: bold;}
@font-face {font-family: mls; src: url(NotoSerifMalayalam-700.ttf);}
* {font-family: body; color: %(INK)s;}
body {font-size: 9.8pt; line-height: 1.55;}
p {margin: 0 0 7pt 0;}
b {font-weight: bold;}
.ml {font-family: body;}
.mls {font-family: mls; color: %(RED)s;}
.hello {font-family: dit; font-style: italic; font-size: 15pt; color: %(RED)s; margin: 0 0 6pt 0;}
h2 {font-family: dsemi; font-size: 15pt; color: %(INK)s; margin: 14pt 0 4pt 0; line-height: 1.2;}
h2 .n {font-family: disp; font-weight: 900; color: %(RED)s;}
.k {font-size: 7pt; color: %(GREY)s; letter-spacing: 1.2pt;}
.v {font-family: dsemi; font-size: 11.5pt; color: %(INK)s; line-height: 1.3;}
.vs {font-size: 8.6pt; color: %(MUT)s;}
table {border-collapse: collapse; width: 100%%;}
td {vertical-align: top;}
.sum td {padding: 6pt 10pt 6pt 0; border-bottom: 0.6pt solid %(RULE)s;}
.list td {font-size: 9pt; padding: 2.4pt 0; line-height: 1.3; border-bottom: 0.4pt solid %(RULE)s;}
.dash {color: %(RED)s; font-weight: bold;}
.tip td {padding: 4pt 0; border-bottom: 0.6pt solid %(RULE)s; font-size: 9.2pt; line-height: 1.45;}
.tn {font-family: disp; font-weight: 900; font-size: 17pt; color: %(RED)s; width: 30pt; line-height: 1.1;}
.box {background: %(TINT)s; padding: 8pt 11pt; border-left: 2.4pt solid %(RED)s;}
.small {font-size: 8.3pt; color: %(MUT)s; line-height: 1.5;}
.sig {font-family: dit; font-style: italic; font-size: 16pt; color: %(DEEP)s;}
""" % dict(INK=INK, RED=RED, DEEP=DEEP, RULE=RULE, TINT=TINT, GREY=GREY, MUT=MUT)


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _page(doc, b, arc, n):
    """Ivory page with the book's running head: series line, logo, title word with the red full stop, rule."""
    W, H = pymupdf.paper_size("a4")
    p = doc.new_page(width=W, height=H)
    p.draw_rect(p.rect, color=None, fill=rgb(PAPER))
    lr = pymupdf.Rect(W - 40 - 62, 30, W - 40, 92)   # the logo's disc is semi-transparent: solid disc behind it, as on the covers
    p.draw_circle((lr.x0 + lr.width / 2, lr.y0 + lr.height / 2), lr.width / 2 - 1.2, color=None, fill=rgb("#121212"))
    p.insert_image(lr, filename=LOGO)
    p.insert_htmlbox(pymupdf.Rect(48, 36, W - 120, 52),
        f'<div style="font-size:7pt;color:{MUT};letter-spacing:1.6pt">KERALA PSC &#160;·&#160; HOW COME? STUDY PACK &#160;·&#160; '
        f'{"THANK YOU LETTER" if n == 1 else "YOUR PACK"}</div>', css=CSS, archive=arc)
    p.draw_line((48, 56), (W - 120, 56), color=rgb(INK), width=0.7)
    word = "Thank you" if n == 1 else "Inside your pack"
    p.insert_htmlbox(pymupdf.Rect(46, 60, W - 110, 130),
        f'<div style="font-family:disp;font-weight:900;font-size:{40 if n == 1 else 32}pt;color:{INK};line-height:1.05">'
        f'{word}<span style="font-family:disp;font-weight:900;color:{RED}">.</span></div>', css=CSS, archive=arc)
    p.insert_htmlbox(pymupdf.Rect(48, 112 if n == 1 else 104, W - 48, 132),
        f'<div style="font-family:dit;font-style:italic;font-size:10.5pt;color:{RED}">'
        f'{"Order " + esc(b["order_id"]) + " &#160;·&#160; " + esc(b["paid_on"]) if n == 1 else "Every book is yours to keep – download it again any time"}</div>',
        css=CSS, archive=arc)
    p.draw_line((48, 134), (W - 48, 134), color=rgb(RULE), width=0.6)
    return p


def _footer(page, n, prod, arc):
    W, H = page.rect.width, page.rect.height
    page.draw_line((48, H - 40), (W - 48, H - 40), color=rgb(RULE), width=0.6)
    page.insert_htmlbox(pymupdf.Rect(48, H - 34, W - 48, H - 14),
        f'<table><tr><td style="font-size:6.8pt;color:{MUT}">HOW COME? · Purchase acknowledgement · not a tax invoice</td>'
        f'<td style="text-align:center;font-size:6.8pt;color:{GREY}">Join our Telegram channel: {esc(prod["telegram"])} &#160;|&#160; howcome.in</td>'
        f'<td style="text-align:right;font-size:7.5pt;color:{MUT};width:30pt">{n}</td></tr></table>', css=CSS, archive=arc)


def letter(b, prod, out_path):
    """b: dict(name, email, phone, order_id, paid_on, amount(rupees), payment_id)."""
    doc = pymupdf.open()
    arc = pymupdf.Archive(FONTS)
    books = prod["books"]
    full = [x["title"] for x in books if x["group"] == "full"]
    ml = [x["title"] for x in books if x["group"] == "ml"]
    en = [x["title"] for x in books if x["group"] == "en"]
    sub = [x["title"] for x in books if x["group"] == "sub"]   # subject-wise paper books in the full pack (2026-12-03)
    pages_total = sum(x.get("pages", 0) for x in books)
    gift = int(float(b['amount'])) == 0   # free copy for a first-edition member (2026-12-01)
    W, H = pymupdf.paper_size("a4")

    # ---- page 1: letter, order details, stats row, seal
    p = _page(doc, b, arc, 1)

    def cell(k, v, w, small=""):
        return f"<td style='width:{w}pt'><div class='k'>{k}</div><div class='v'>{v}</div>{small}</td>"
    amt = "FREE" if gift else f"<span style='font-family:body;font-weight:bold'>&#8377;</span>{int(float(b['amount'])):,}"
    how = ("First-edition member gift" if gift else
           ("Direct UPI" if str(b.get('method') or '').startswith('direct') else "Paid through Razorpay"))
    if b.get("upgrade_from") and not gift:
        how += f" · upgrade from {esc(b['upgrade_from'])}"
    trs = (f"<tr>{cell('ORDER ID / MEMBER ID', esc(b['order_id']), 250)}{cell('DATE OF PURCHASE', esc(b['paid_on']), 250)}</tr>"
           f"<tr>{cell('AMOUNT PAID', amt, 250, f'<div class=vs>{how}</div>')}{cell('PAYMENT ID', esc(b.get('payment_id') or '—'), 250)}</tr>"
           f"<tr>{cell('LICENSED TO', esc(b['name']), 250, '<div class=vs>' + esc(b['phone']) + ' &#160;·&#160; ' + esc(b['email']) + '</div>')}"
           f"{cell('VERIFIED', 'Email · WhatsApp', 250, '<div class=vs>Your copy is ready in My Purchases</div>')}</tr>")
    html = f"""
<div class="hello">Dear {esc(b['name'].title())},</div>
<p>Thank you for choosing <b>HOW COME?</b> for your Kerala PSC preparation. Your copy of the
<b>{esc(prod['name'])}</b> was made specially for you – real PSC questions from {prod.get('years', '2020-2026').replace('-', ' to ')},
arranged {'paper-wise and topic-wise' if full else 'topic-wise'}, with the answers from PSC's Final Answer Key marked.</p>
<p class="ml">നിങ്ങളുടെ വിശ്വാസത്തിന് ഹൃദയം നിറഞ്ഞ നന്ദി. ഓരോ ദിവസവും കുറച്ച് ചോദ്യങ്ങൾ – പതിവായി – അതാണ് വിജയത്തിന്റെ രഹസ്യം!</p>
<h2><span class="n">01</span>&#160; Your order</h2>
<table class="sum">{trs}</table>
<h2><span class="n">02</span>&#160; Your copy</h2>
<p>Your books stay in <b>My Purchases</b> on howcome.in – download them again any time.
Please keep your Member ID <b>{esc(b['order_id'])}</b> safe.</p>
<p style="margin-top:12pt">With every good wish for your exam,</p>
<div class="sig">Team HOW COME?</div>
<div class="small">{esc(prod['telegram'])} &#160;·&#160; Every failure is a lesson.</div>
"""
    sp, _ = p.insert_htmlbox(pymupdf.Rect(48, 146, W - 48, H - 128), html, css=CSS, archive=arc, scale_low=0.85)

    # stats row, as on the book covers: big Fraunces numbers in red, small labels
    y = H - 118
    p.draw_line((48, y), (W - 48, y), color=rgb(INK), width=0.7)
    stats = [(f"{len(books)}", "PDF books"), (f"{pages_total:,}", "pages"), (prod.get("years", "2020-2026").replace("-20", "–"), "PSC questions"),
             ("FREE" if gift else f"&#8377;{int(float(b['amount'])):,}", "member gift" if gift else "one-time payment")]
    cells = "".join(f"<td style='width:25%'><div style='font-family:disp;font-weight:900;font-size:20pt;color:{RED};line-height:1.1'>"
                    f"{v.replace('&#8377;', '<span style=font-family:body;font-weight:bold>&#8377;</span>')}</div>"
                    f"<div style='font-size:7.4pt;color:{MUT}'>{k}</div></td>" for v, k in stats)
    p.insert_htmlbox(pymupdf.Rect(48, y + 8, W - 124, y + 64), f"<table><tr>{cells}</tr></table>", css=CSS, archive=arc)

    # seal in the accent colour
    c = pymupdf.Point(W - 82, y + 32)
    p.draw_circle(c, 30, color=rgb(RED), width=1.4)
    p.draw_circle(c, 25.5, color=rgb(RED), width=0.5)
    seal = "GIFT" if gift else "PAID"
    p.insert_text((c.x - pymupdf.get_text_length(seal, "tibo", 14) / 2, c.y + 5), seal, fontname="tibo", fontsize=14,
                  color=rgb(RED), morph=(c, pymupdf.Matrix(-14)))
    _footer(p, 1, prod, arc)

    # ---- page 2: what's inside, how to use it, licence
    p = _page(doc, b, arc, 2)

    def col(items):
        return "".join(f"<tr><td><span class='dash'>–</span>&#160; {esc(x)}</td></tr>" for x in items)
    if ml or en:
        inside = ((f"""<div class="box"><b>{esc(full[0])}</b> – every paper in exam order, with the final answer key marked.</div>""" if full else '')
                  + ''.join(f'<div class="box" style="margin-top:6pt"><b>{esc(t)}</b></div>' for t in sub) + f"""
<table style="margin-top:6pt"><tr>
<td style="width:50%;padding-right:10pt"><div class="k" style="margin-bottom:3pt">MALAYALAM MEDIUM · {len(ml)} BOOKS</div><table class="list">{col(ml)}</table></td>
<td style="width:50%;padding-left:10pt"><div class="k" style="margin-bottom:3pt">ENGLISH MEDIUM · {len(en)} BOOKS</div><table class="list">{col(en)}</table></td>
</tr></table>""")
    else:
        labels = prod.get("labels", {})
        inside = "".join(
            f'<div class="k" style="margin:8pt 0 3pt">{esc(labels.get(g, g)).upper()}</div><table class="list">'
            f'{col([x["title"] + " · " + format(x.get("pages", 0), ",") + " pages" for x in books if x["group"] == g])}</table>'
            for g in dict.fromkeys(x["group"] for x in books))
    tips = ["Start with the topic-wise books of your weakest subjects – questions on the same point sit together, so patterns jump out.",
            "Cover the answer mark, attempt, then check. Repeat the questions you got wrong after 3 days."]
    if full:
        tips.append("Attempt full papers from the Full Papers book at your convenience – timing yourself like the real exam helps.")
    tips.append(f"Join {esc(prod['telegram'])} for more practice and PDFs.")
    tip_rows = "".join(f"<tr><td style='width:28pt'><span style='font-family:disp;font-weight:900;font-size:17pt;color:{RED};line-height:1'>{i}</span></td>"
                       f"<td style='padding-top:5pt'>{t}</td></tr>" for i, t in enumerate(tips, 1))
    html2 = f"""
<h2 style="margin-top:0"><span class="n">03</span>&#160; What's inside <span class="mls" style="font-size:12pt">&#160;ഉള്ളടക്കം</span></h2>
{inside}
<h2><span class="n">04</span>&#160; How to get the most from it</h2>
<table class="tip">{tip_rows}</table>
<h2><span class="n">05</span>&#160; Your personal licence</h2>
<div class="box"><p class="small" style="margin:0">This copy is licensed only to <b>{esc(b['name'])}</b> ({esc(b['order_id'])}) for personal study. Your name, email and
phone number are printed on every page, and every file carries a hidden ID unique to you. Please do not forward, upload,
sell or print it for others – a shared copy is traced back to the buyer, access to your downloads is closed, and action may be taken under the Copyright Act, 1957.
Printing and highlighting for your own study is welcome.</p></div>
<p class="small" style="margin-top:7pt">Need help or lost your files? Sign in on howcome.in and open My Purchases, or message us with your Member ID.</p>
"""
    p.insert_htmlbox(pymupdf.Rect(48, 146, W - 48, H - 48), html2, css=CSS, archive=arc, scale_low=0.75)
    _footer(p, 2, prod, arc)
    doc.set_metadata({"title": f"Thank you – {b['name']} – {b['order_id']}", "author": "HOW COME PSC",
                      "subject": f"Licensed to {b['name']} ({b['order_id']})", "keywords": f"HCID {b['order_id']}"})
    doc.save(out_path, garbage=3, deflate=True)
    return out_path
