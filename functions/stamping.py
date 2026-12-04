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
TEAL, GOLD, INK, MUT, BG = "#0e3b43", "#c9a24b", "#13232a", "#5b6b70", "#f4f6f6"


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


CSS = """
@font-face {font-family: mont; src: url(Montserrat-Regular.ttf);}
@font-face {font-family: mont; src: url(Montserrat-Bold.ttf); font-weight: bold;}
@font-face {font-family: montsb; src: url(Montserrat-SemiBold.ttf);}
@font-face {font-family: play; src: url(Playfair-Regular.ttf);}
@font-face {font-family: play; src: url(Playfair-Bold.ttf); font-weight: bold;}
@font-face {font-family: ml; src: url(NotoSansMalayalamMix-400.ttf);}
@font-face {font-family: ml; src: url(NotoSansMalayalamMix-700.ttf); font-weight: bold;}
* {font-family: mont, ml; color: %(INK)s;}
body {font-size: 10.2pt; line-height: 1.5;}
p {margin: 0 0 7pt 0;}
.ml {font-family: ml;}
h1 {font-family: play; font-weight: bold; font-size: 21pt; color: %(TEAL)s; margin: 0 0 8pt 0; line-height: 1.2;}
h2 {font-family: play; font-weight: bold; font-size: 14pt; color: %(TEAL)s; margin: 12pt 0 5pt 0;}
.k {font-family: montsb; font-size: 7.6pt; color: %(MUT)s; letter-spacing: 0.6pt;}
.v {font-size: 10pt; font-weight: bold; color: %(INK)s;}
table {border-collapse: collapse; width: 100%%;}
td {vertical-align: top;}
.sum td {padding: 5pt 9pt; border-bottom: 0.6pt solid #dde3e4; background: %(BG)s;}
.chip td {text-align: center; padding: 7pt 4pt;}
.c1 {background: #e8f1f2;} .c2 {background: %(TEAL)s;} .c3 {background: #fbf3df;}
.cl {font-family: montsb; font-size: 7.5pt; letter-spacing: 0.6pt;}
.cb {font-family: play; font-weight: bold; font-size: 17pt; line-height: 1.15;}
.sig {font-family: play; font-size: 15pt; color: %(TEAL)s;}
.small {font-size: 8.4pt; color: %(MUT)s; line-height: 1.45;}
.list td {font-size: 8.9pt; padding: 2.2pt 4pt; line-height: 1.3;}
.tick {color: %(GOLD)s; font-weight: bold;}
.box {background: #fbf3df; padding: 8pt 10pt; border-left: 3pt solid %(GOLD)s;}
""" % dict(INK=INK, TEAL=TEAL, MUT=MUT, BG=BG, GOLD=GOLD)


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _band(page, b, sub, arc):
    W = page.rect.width
    page.draw_rect(pymupdf.Rect(0, 0, W, 118), color=None, fill=rgb(TEAL))
    page.draw_rect(pymupdf.Rect(0, 118, W, 121.5), color=None, fill=rgb(GOLD))
    page.insert_image(pymupdf.Rect(40, 22, 114, 96), filename=LOGO)
    page.insert_htmlbox(pymupdf.Rect(128, 30, 380, 100),
        f'<div style="font-family:play;font-weight:bold;font-size:25pt;color:#fff;line-height:1.1">HOW COME?</div>'
        f'<div style="font-family:mont;font-size:8.6pt;color:#cfe0e2;margin-top:4pt">{esc(sub)}</div>', css=CSS, archive=arc)
    page.insert_htmlbox(pymupdf.Rect(370, 34, W - 40, 100),
        f'<div style="text-align:right;font-family:montsb;font-size:8pt;color:{GOLD};letter-spacing:2pt">THANK YOU LETTER</div>'
        f'<div style="text-align:right;font-family:play;font-weight:bold;font-size:15pt;color:#fff;margin-top:3pt">{esc(b["order_id"])}</div>'
        f'<div style="text-align:right;font-family:mont;font-size:8pt;color:#cfe0e2">{esc(b["paid_on"])}</div>', css=CSS, archive=arc)


def _footer(page, n, prod, arc):
    W, H = page.rect.width, page.rect.height
    page.draw_line((40, H - 44), (W - 40, H - 44), color=rgb("#dde3e4"), width=0.6)
    page.insert_htmlbox(pymupdf.Rect(40, H - 38, W - 40, H - 14),
        f'<div style="font-family:mont;font-size:7.4pt;color:{MUT};text-align:center">Purchase acknowledgement · not a tax invoice &#160;·&#160; '
        f'howcome.in &#160;·&#160; {esc(prod["telegram"])} &#160;·&#160; page {n} of 2</div>', css=CSS, archive=arc)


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
    W, H = pymupdf.paper_size("a4")
    p = doc.new_page(width=W, height=H)
    _band(p, b, prod["name"], arc)

    def cell(k, v, w):
        return f"<td style='width:{w}pt'><div class='k'>{k}</div><div class='v'>{v}</div></td>"
    gift = int(float(b['amount'])) == 0   # free copy for a first-edition member (2026-12-01)
    amt = "FREE &#160;·&#160; First-edition member" if gift else f"&#8377;{int(float(b['amount'])):,}.00 &#160;·&#160; {'Direct UPI' if str(b.get('method') or '').startswith('direct') else 'Razorpay'}"
    if b.get("upgrade_from") and not gift:
        amt += f" &#160;·&#160; upgrade from {esc(b['upgrade_from'])}"
    got = f"{len(books)} personal PDFs · {pages_total:,} pages"
    ver = "<span class='tick'>&#10003;</span> Email &#160;&#160;<span class='tick'>&#10003;</span> WhatsApp"
    lic = (f"{esc(b['name'])} <span style='font-weight:normal;font-size:9pt'>&#160;·&#160; {esc(b['phone'])} "
           f"&#160;·&#160; {esc(b['email'])}</span>")
    trs = (f"<tr>{cell('ORDER ID / MEMBER ID', esc(b['order_id']), 245)}{cell('DATE OF PURCHASE', esc(b['paid_on']), 245)}</tr>"
           f"<tr>{cell('AMOUNT PAID', amt, 245)}{cell('PAYMENT ID', esc(b.get('payment_id') or '—'), 245)}</tr>"
           f"<tr>{cell('WHAT YOU GET', got, 245)}{cell('VERIFIED', ver, 245)}</tr>"
           f"<tr><td colspan='2'><div class='k'>LICENSED TO</div><div class='v'>{lic}</div></td></tr>")
    up = prod.get("update_price")
    free = prod.get("free_next_update")   # only the ₹699 pack: next update free (2026-12-04)
    if not free:   # other products: no free update – new editions at the member price, or upgrade to the full pack
        _u = prod.get("upgrade_to") or []
        _u = [PRODUCTS_FOR_LETTER[x] for x in ([_u] if isinstance(_u, str) else _u) if x in PRODUCTS_FOR_LETTER]
        tgt = _u[-1] if _u else None   # the biggest upgrade (the full pack) goes in the chip
        diff = int(tgt["price"]) - int(prod["price"]) if tgt else None
        also = "".join(f" (or the <b>{esc(x['name'])}</b> for &#8377;{int(x['price']) - int(prod['price'])})" for x in _u[:-1])
        chips = (f'<td class="c1" style="width:158pt"><div class="cl" style="color:{TEAL}">THIS SET</div><div class="cb" style="color:{TEAL}">&#8377;{int(float(b["amount"]))}</div><div class="cl" style="color:{MUT}">PAID &#10003;</div></td>'
                 + (f'<td style="width:6pt"></td><td class="c3" style="width:158pt"><div class="cl" style="color:#8a6a1e">EACH NEW EDITION</div><div class="cb" style="color:{TEAL}">&#8377;{up}</div>'
                    f'<div class="cl" style="color:{MUT}">MEMBER PRICE</div></td>' if up else '')
                 + (f'<td style="width:6pt"></td><td class="c2" style="width:{158 if up else 324}pt"><div class="cl" style="color:{GOLD}">UPGRADE ANYTIME</div><div class="cb" style="color:#ffffff">&#8377;{diff}</div>'
                    f'<div class="cl" style="color:#cfe0e2">{"FOR THE " + str(len(tgt["books"])) + "-BOOK PACK" if up else "FOR THE FULL " + str(len(tgt["books"])) + "-BOOK PSC PYQ PACK"}</div></td>' if tgt else ''))
        upd_p = (f"When a new edition with the latest papers is released, you can update your copy for just <b>&#8377;{up}</b> "
                 "from My Purchases on howcome.in. " if up else "")
        benefit_p = (f"<p style='margin-top:8pt'>{upd_p}Want every subject? Upgrade to the full <b>{esc(tgt['name'])}</b> for just <b>&#8377;{diff}</b> "
                     f"{also} from My Purchases on howcome.in – you only pay the difference. Please keep your Member ID <b>{esc(b['order_id'])}</b> safe.</p>"
                     if tgt else f"<p style='margin-top:8pt'>{upd_p}Please keep your Member ID <b>{esc(b['order_id'])}</b> safe.</p>")
    if not free:
        benefits = '<table class="chip"><tr>' + chips + '</tr></table>' + benefit_p
    else:
        benefits = f"""<table class="chip"><tr>
<td class="c1" style="width:158pt"><div class="cl" style="color:{TEAL}">THIS PACK</div><div class="cb" style="color:{TEAL}">{'FREE' if gift else '&#8377;' + str(int(float(b['amount'])))}</div><div class="cl" style="color:{MUT}">{'MEMBER GIFT &#10003;' if gift else 'PAID &#10003;'}</div></td>
<td style="width:6pt"></td>
<td class="c2" style="width:158pt"><div class="cl" style="color:{GOLD}">NEXT UPDATE</div><div class="cb" style="color:#ffffff">{'&#8377;' + str(up) if gift else 'FREE'}</div><div class="cl" style="color:#cfe0e2">{'MEMBER PRICE' if gift else 'NEW PAPERS ADDED'}</div></td>
<td style="width:6pt"></td>
<td class="c3" style="width:158pt"><div class="cl" style="color:#8a6a1e">EVERY UPDATE AFTER</div><div class="cb" style="color:{TEAL}">&#8377;{up}</div><div class="cl" style="color:{MUT}">MEMBER PRICE</div></td>
</tr></table>
{(f"<p style='margin-top:8pt'>This edition is our thank-you gift for supporting the first edition. Every new update is just "
  f"<b>&#8377;{up}</b> for you – it will appear in My Purchases on howcome.in. Please keep your Member ID <b>{esc(b['order_id'])}</b> safe.</p>")
 if gift else
 (f"<p style='margin-top:8pt'>When the next updated pack is released, it appears <b>free</b> in My Purchases on howcome.in – "
  f"nothing to fill in. After that, every new update is just <b>&#8377;{up}</b> for you. Please keep your "
  f"Member ID <b>{esc(b['order_id'])}</b> safe.</p>")}
"""
    html = f"""
<h1>Dear {esc(b['name'].title())},</h1>
<p>Thank you for choosing <b>HOW COME?</b> for your Kerala PSC preparation. Your copy of the
<b>{esc(prod['name'])}</b> was made specially for you – real PSC questions from 2020 to 2026,
arranged paper-wise and topic-wise, with the final answer keys marked.</p>
<p class="ml">നിങ്ങളുടെ വിശ്വാസത്തിന് ഹൃദയം നിറഞ്ഞ നന്ദി. ഓരോ ദിവസവും കുറച്ച് ചോദ്യങ്ങൾ – പതിവായി – അതാണ് വിജയത്തിന്റെ രഹസ്യം!</p>
<h2>Your order</h2>
<table class="sum">{trs}</table>
<h2>Your member benefits</h2>
{benefits}
<p style="margin-top:12pt">With every good wish for your exam,</p>
<div class="sig">Team HOW COME?</div>
<div class="small">{esc(prod['telegram'])} &#160;·&#160; Every failure is a lesson.</div>
"""
    sp, _ = p.insert_htmlbox(pymupdf.Rect(48, 140, W - 48, H - 52), html, css=CSS, archive=arc, scale_low=0.85)
    bottom = (H - 52) - sp
    c = pymupdf.Point(W - 112, bottom - 26)
    p.draw_circle(c, 32, color=rgb(GOLD), width=1.6)
    p.draw_circle(c, 27, color=rgb(GOLD), width=0.6)
    seal = "GIFT" if gift else "PAID"
    p.insert_text((c.x - pymupdf.get_text_length(seal, "hebo", 15) / 2, c.y + 6), seal, fontname="hebo", fontsize=15,
                  color=rgb(GOLD), morph=(c, pymupdf.Matrix(-14)))
    _footer(p, 1, prod, arc)

    p = doc.new_page(width=W, height=H)
    _band(p, b, prod["name"], arc)

    def col(items):
        return "".join(f"<tr><td><span class='tick'>&#10003;</span>&#160; {esc(x)}</td></tr>" for x in items)
    if ml or en:
        inside = (f"""<div class="box"><b>{esc(full[0]) if full else 'Full Question Papers'}</b> – every paper in exam order, with the final answer key marked.</div>{''.join(f'<div class="box" style="margin-top:6pt"><b>{esc(t)}</b></div>' for t in sub)}
<table style="margin-top:8pt"><tr>
<td style="width:50%;padding-right:8pt"><div class="k" style="margin-bottom:3pt">TOPIC-WISE BOOKS · MALAYALAM MEDIUM ({len(ml)})</div><table class="list">{col(ml)}</table></td>
<td style="width:50%;padding-left:8pt"><div class="k" style="margin-bottom:3pt">TOPIC-WISE BOOKS · ENGLISH MEDIUM ({len(en)})</div><table class="list">{col(en)}</table></td>
</tr></table>""")
    else:
        labels = prod.get("labels", {})
        inside = "".join(
            f'<div class="k" style="margin:8pt 0 3pt">{esc(labels.get(g, g)).upper()}</div><table class="list">{col([x["title"] + " · " + format(x.get("pages", 0), ",") + " pages" for x in books if x["group"] == g])}</table>'
            for g in dict.fromkeys(x["group"] for x in books))
    html2 = f"""
<h1 style="font-size:18pt">What's inside your {'pack' if ml or en else 'set'}</h1>
{inside}
<h2>How to get the most from it</h2>
<table class="list">
<tr><td><b>1.</b>&#160; Start with the topic-wise books of your weakest subjects – questions on the same point sit together, so patterns jump out.</td></tr>
<tr><td><b>2.</b>&#160; Cover the answer mark, attempt, then check. Repeat questions you got wrong after 3 days.</td></tr>
<tr><td><b>3.</b>&#160; Attempt full papers from the Full Papers book at your convenience – timing yourself like the real exam helps.</td></tr>
<tr><td><b>4.</b>&#160; Join {esc(prod['telegram'])} for more English practice and PDFs.</td></tr>
</table>
<h2>Your personal licence</h2>
<p class="small">This copy is licensed only to <b>{esc(b['name'])}</b> ({esc(b['order_id'])}) for personal study. Your name, email and
phone number are printed on every page, and every file carries a hidden ID unique to you. Please do not forward, upload,
sell or print it for others – a shared copy is traced back to the buyer, {'the free and member-price updates are cancelled, ' if prod.get('free_next_update') else 'member-price updates and other member benefits are cancelled, ' if prod.get('update_price') else 'member benefits are cancelled, '}and action may be taken under the Copyright Act, 1957.
Printing and highlighting for your own study is welcome.</p>
<p class="small">Need help or lost your files? Sign in on howcome.in and open My Purchases, or message us with your Member ID.</p>
"""
    p.insert_htmlbox(pymupdf.Rect(48, 140, W - 48, H - 52), html2, css=CSS, archive=arc, scale_low=0.8)
    _footer(p, 2, prod, arc)
    doc.set_metadata({"title": f"Thank you – {b['name']} – {b['order_id']}", "author": "HOW COME PSC",
                      "subject": f"Licensed to {b['name']} ({b['order_id']})", "keywords": f"HCID {b['order_id']}"})
    doc.save(out_path, garbage=3, deflate=True)
    return out_path
