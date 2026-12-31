"""HOW COME? PDF shop — Firebase Cloud Functions (Python, 2nd gen, Mumbai region).

Flow (no manual work per sale):
  1. Signed-in buyer with a confirmed email calls create_order  -> Razorpay order + our order code (HC-12345)
  2. Razorpay checkout in the browser -> confirm_payment (signature check + capture)   [razorpay_webhook is the backup]
  3. Buyer sends "HOW COME order HC-12345" from their own WhatsApp -> whatsapp_webhook links that number to the
     order (this proves the phone number), marks it verified and replies with the My Purchases link
  4. My Purchases calls get_download_link per book -> the book is stamped with name/email/phone/order code on demand
     and a private download link is returned. Stamped copies are deleted after 2 days (cleanup_stamped) and remade on request.

Also: question_report_alert / question_report_fallback_alert send each "Report this question" from the app
to the owner's Telegram (set up with shop-setup/14 TELEGRAM REPORT ALERTS.bat).
And: daily_mock_polls posts the day's mock test to the Telegram channel as quiz polls,
and daily_mock_revision posts an older mock again every morning (set up with shop-setup/15 DAILY MOCK POLLS.bat).
And: psc_updates posts new keralapsc.gov.in uploads (notifications, lists, answer keys) to the same channel.

Secrets (set once with `firebase functions:secrets:set NAME`):
  RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, WHATSAPP_TOKEN, WHATSAPP_APP_SECRET, TELEGRAM_BOT_TOKEN,
  TELEGRAM_QUIZ_BOT_TOKEN
Plain settings live in functions/.env (see .env.example).
"""
import base64, datetime, hashlib, hmac, json, os, re, secrets, tempfile, time, traceback, uuid
from urllib.parse import quote

import requests
from firebase_admin import firestore, initialize_app, messaging, storage
from google.api_core.exceptions import AlreadyExists
from firebase_functions import firestore_fn, https_fn, options, params, scheduler_fn

import psc_feed
import stamping

initialize_app()
options.set_global_options(region="asia-south1", max_instances=10)

RZP_KEY_ID = params.StringParam("RAZORPAY_KEY_ID")
RZP_KEY_SECRET = params.SecretParam("RAZORPAY_KEY_SECRET")
RZP_WEBHOOK_SECRET = params.SecretParam("RAZORPAY_WEBHOOK_SECRET")
WA_TOKEN = params.SecretParam("WHATSAPP_TOKEN")
WA_APP_SECRET = params.SecretParam("WHATSAPP_APP_SECRET")
WA_PHONE_NUMBER_ID = params.StringParam("WHATSAPP_PHONE_NUMBER_ID")
WA_VERIFY_TOKEN = params.StringParam("WHATSAPP_VERIFY_TOKEN")
WA_NUMBER = params.StringParam("WHATSAPP_DISPLAY_NUMBER", default="917012609326")
SITE = params.StringParam("PUBLIC_SITE", default="https://howcome.in")
TEST_PRICE = params.StringParam("TEST_PRICE_RUPEES", default="")   # e.g. "1" for a live ₹1 test; leave empty for real prices
# While Razorpay is in TEST mode, anyone could "pay" with a test card and get real books.
# So test-mode orders are allowed only for these emails (comma-separated). Live keys: open to everyone (2026-12-01).
TESTERS = params.StringParam("SHOP_TEST_EMAILS", default="paggyandrews@gmail.com")
GRAPH = "https://graph.facebook.com/v25.0"
TG_TOKEN = params.SecretParam("TELEGRAM_BOT_TOKEN")
TG_CHAT = params.StringParam("TELEGRAM_ADMIN_CHAT_ID", default="")
TG_QUIZ_TOKEN = params.SecretParam("TELEGRAM_QUIZ_BOT_TOKEN")   # the quiz bot, an admin of the channel
TG_CHANNEL = "@howcomepsc"

PRODUCTS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "products.json"), encoding="utf-8"))
CORS = options.CorsOptions(cors_origins=["https://howcome.in", "https://www.howcome.in", "https://how-come.pages.dev",
                                         "http://localhost:5173", "http://localhost:4173"], cors_methods=["get", "post"])
CODE_RE = re.compile(r"\bHC\s*-?\s*(\d{5})\b", re.I)
KEY_RE = re.compile(r"#\s*([A-Za-z2-9]{5})\b")
KEY_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
PAID_STATES = ("paid", "verified")


def db():
    return firestore.client()


def now():
    return datetime.datetime.now(datetime.timezone.utc)


def err(code, msg):
    return https_fn.HttpsError(getattr(https_fn.FunctionsErrorCode, code), msg)


def need_user(req, verified=True):
    if not req.auth:
        raise err("UNAUTHENTICATED", "Please sign in first.")
    tok = req.auth.token or {}
    if verified and not tok.get("email_verified"):
        raise err("FAILED_PRECONDITION", "Please confirm your email address first.")
    return req.auth.uid, tok


def price_rupees(prod, base=None):
    t = (TEST_PRICE.value or "").strip()
    return int(t) if t.isdigit() and int(t) > 0 else int(prod["price"] if base is None else base)


def paid_orders(uid):
    return [d.to_dict() for d in db().collection("orders").where("uid", "==", uid).stream()
            if (d.to_dict() or {}).get("status") in PAID_STATES]


def upgrade_targets(prod):
    """Products this one can be upgraded to by paying the difference ("upgrade_to" is one id or a list)."""
    t = prod.get("upgrade_to") or []
    return [x for x in ([t] if isinstance(t, str) else t) if x in PRODUCTS]


def upgrade_from(owned, pid):
    """The owned order that gives the biggest credit towards pid (e.g. ₹199 set -> ₹299 set / ₹699 pack,
    ₹299 set -> ₹699 pack), or None. The buyer pays pid's price minus that product's price."""
    best = None
    for o in owned:
        src = PRODUCTS.get(o.get("productId"), {})
        if pid in upgrade_targets(src) and (best is None or int(src["price"]) > int(PRODUCTS[best["productId"]]["price"])):
            best = o
    return best


def pick_options(prod):
    """Books a buyer may choose as the free extra (₹349 Full Papers + any 1 topic-wise book, 2026-12-04)."""
    pk = prod.get("pick")
    if not pk:
        return []
    # English & Malayalam books are excluded (sold separately at ₹199) — 2026-12-07
    return [b for b in PRODUCTS[pk["from"]]["books"]
            if b["group"] in pk["groups"] and b["id"] not in pk.get("exclude", [])]


def picked_book(prod, book_id):
    pk = prod.get("pick") or {}
    b = next((x for x in pick_options(prod) if x["id"] == book_id), None)
    if not b:
        return None
    medium = (pk.get("mediums") or {}).get(b["group"])
    title = f"{b['title']} – Topic-wise PYQ Book" + (f" ({medium})" if medium and b["title"] not in ("English", "Malayalam") else "")
    # the buyer's copy is stamped from the full pack's master (no second upload)
    return dict(b, group=pk.get("group", "tw"), title=title, master=b.get("master") or f"{pk['from']}/{b['file']}")


def order_books(o):
    """Books of an order: the product's fixed books plus the one the buyer picked (if the product has a pick)."""
    prod = PRODUCTS.get(o.get("productId"), {})
    books = list(prod.get("books", []))
    if prod.get("pick") and o.get("pickBookId"):
        pb = picked_book(prod, o["pickBookId"])
        if pb:
            books.append(pb)
    return books


def wa_link(code, key):
    return f"https://wa.me/{WA_NUMBER.value}?text=" + quote(f"HOW COME order {code} #{key}")


def fmt_phone(wa_id):
    d = re.sub(r"\D", "", wa_id or "")
    if len(d) == 12 and d.startswith("91"):
        return f"+91 {d[2:7]} {d[7:]}"
    return "+" + d


def rzp(method, path, **kw):
    r = requests.request(method, "https://api.razorpay.com/v1" + path, auth=(RZP_KEY_ID.value, RZP_KEY_SECRET.value),
                         timeout=20, **kw)
    if r.status_code >= 400:
        print("razorpay error", r.status_code, r.text[:500])
        raise err("UNAVAILABLE", "Payment service error. Please try again in a minute.")
    return r.json()


def public_order(o):
    prod = PRODUCTS.get(o.get("productId"), {})
    out = {k: o.get(k) for k in ("code", "productId", "status", "name", "email", "phone")}
    out["amount"] = (o.get("amount") or 0) // 100
    out["productName"] = prod.get("name")
    for k in ("createdAt", "paidAt", "verifiedAt"):
        v = o.get(k)
        out[k] = v.isoformat() if hasattr(v, "isoformat") else None
    if o.get("status") in PAID_STATES:
        out["waLink"] = wa_link(o["code"], o.get("waKey", ""))
        out["waText"] = f"HOW COME order {o['code']} #{o.get('waKey', '')}"
        out["books"] = [dict(id=b["id"], title=b["title"], group=b["group"], pages=b["pages"], mb=round(b["bytes"] / 2**20, 1))
                        for b in order_books(o)]
        ups = [dict(to=t, price=int(PRODUCTS[t]["price"]) - int(prod["price"])) for t in upgrade_targets(prod)]
        if ups:
            out["upgrades"] = ups
            out["upgradeTo"], out["upgradePrice"] = ups[-1]["to"], ups[-1]["price"]   # older app builds read these
    return out


# ------------------------------------------------------------------ coupons (2026-12-06)
# Firestore coupons/{CODE}: amountOff (₹), productIds (list, empty = any), email (optional, only that buyer),
# used (bool). A coupon is single-use: it is marked used when an order with it is paid.
# multi (bool, 2026-12-27): many buyers can use it; it is never marked used, only counted in "uses".
def find_coupon(raw, pid, email):
    code = re.sub(r"\s+", "", str(raw or "")).upper()
    if not code:
        return None, None
    snap = db().collection("coupons").document(code).get()
    c = snap.to_dict() if snap.exists else None
    if not c or c.get("disabled"):
        raise err("NOT_FOUND", "This coupon code is not valid.")
    if c.get("used") and not c.get("multi"):
        raise err("FAILED_PRECONDITION", "This coupon code has already been used.")
    if c.get("productIds") and pid not in c["productIds"]:
        raise err("FAILED_PRECONDITION", "This coupon code is not valid for this book.")
    if c.get("email") and c["email"].lower() != (email or "").lower():
        raise err("PERMISSION_DENIED", "This coupon code is linked to a different account.")
    return code, int(c.get("amountOff") or 0)


@https_fn.on_call(cors=CORS)
def check_coupon(req: https_fn.CallableRequest):
    uid, tok = need_user(req)
    d = req.data or {}
    code, off = find_coupon(d.get("code"), d.get("productId"), tok.get("email"))
    if not code:
        raise err("INVALID_ARGUMENT", "Please type a coupon code.")
    return {"code": code, "amountOff": off}


# ------------------------------------------------------------------ 1. create order
@https_fn.on_call(cors=CORS, secrets=[RZP_KEY_SECRET])
def create_order(req: https_fn.CallableRequest):
    uid, tok = need_user(req)
    data = req.data or {}
    pid = data.get("productId", "pyq-pack-399")
    prod = PRODUCTS.get(pid)
    if not prod or prod.get("on_sale") is False:   # only the ₹399 pack is sold (2026-12-18)
        raise err("NOT_FOUND", "This product is not available.")
    pick_id = None
    if prod.get("pick"):
        pick_id = str(data.get("pickBookId", ""))
        if not any(b["id"] == pick_id for b in pick_options(prod)):
            raise err("INVALID_ARGUMENT", "Please choose your topic-wise book.")
    name = re.sub(r"\s+", " ", str(data.get("name", ""))).strip()
    if not (2 <= len(name) <= 60) or not re.fullmatch(r"[A-Za-zഀ-ൿ .'-]+", name):
        raise err("INVALID_ARGUMENT", "Please type your full name (letters only). It is printed on your copy.")
    name = name.title() if name.isascii() else name
    email = (tok.get("email") or "").lower()
    if RZP_KEY_ID.value.startswith("rzp_test_") and email not in [e.strip().lower() for e in TESTERS.value.split(",") if e.strip()]:
        raise err("FAILED_PRECONDITION", "The HOW COME store opens very soon. Please check back in a day or two.")

    owned = paid_orders(uid)
    done = [o for o in owned if o.get("productId") == pid]
    if done:
        raise err("ALREADY_EXISTS", f"You already own this (order {done[0]['code']}). Open My Purchases.")
    bigger = [o for o in owned if pid in PRODUCTS.get(o.get("productId"), {}).get("includes", [])]
    if bigger:
        raise err("ALREADY_EXISTS", f"Your {PRODUCTS[bigger[0]['productId']]['short']} (order {bigger[0]['code']}) already includes these books. Open My Purchases.")
    # ₹9 any-1-topic-wise-book offer (2026-12-08): ends Sun 13 Dec 2026 23:59:59 IST, first purchase only
    offer = prod.get("offer") or {}
    if offer.get("ends") and now() > datetime.datetime.fromisoformat(offer["ends"]):
        raise err("FAILED_PRECONDITION", "Sorry, this offer has ended.")
    if offer.get("first_purchase_only") and owned:
        raise err("FAILED_PRECONDITION", "This ₹9 offer is for first-time buyers only, and your account already has a purchase. Open My PDF.")

    up = upgrade_from(owned, pid)   # ₹199 / ₹299 set owners pay only the difference
    base = int(prod["price"]) - int(PRODUCTS[up["productId"]]["price"]) if up else None
    coupon, off = find_coupon(data.get("couponCode"), pid, email)
    off = off or 0   # no coupon -> find_coupon returns (None, None); 2026-12-08 fix for "Something went wrong" on every order
    amount = max(1, price_rupees(prod, base) - off) * 100
    for _ in range(20):
        code = f"HC-{secrets.randbelow(90000) + 10000}"
        ref = db().collection("orders").document(code)
        if not ref.get().exists:
            break
    else:
        raise err("INTERNAL", "Please try again.")
    ro = rzp("POST", "/orders", json={"amount": amount, "currency": "INR", "receipt": code,
                                       "notes": {"orderCode": code, "uid": uid, "product": pid}})
    ref.create({"code": code, "uid": uid, "productId": pid, "amount": amount, "currency": "INR", "status": "created",
                "name": name, "email": email, "phone": None, "waId": None, "rzpOrderId": ro["id"],
                "rzpPaymentId": None, "createdAt": now(), "upgradeFrom": up["code"] if up else None, "pickBookId": pick_id,
                "couponCode": coupon, "couponOff": off if coupon else None,
                "waKey": "".join(secrets.choice(KEY_CHARS) for _ in range(5))})
    return {"orderCode": code, "rzpOrderId": ro["id"], "amount": amount, "currency": "INR", "keyId": RZP_KEY_ID.value,
            "name": name, "email": email, "productName": prod["name"]}


def mark_paid(code, payment):
    ref = db().collection("orders").document(code)

    @firestore.transactional
    def tx(t):
        snap = ref.get(transaction=t)
        if not snap.exists:
            return None
        o = snap.to_dict()
        cref = db().collection("coupons").document(o["couponCode"]) if o.get("couponCode") else None
        csnap = cref.get(transaction=t) if cref else None   # transactions need every read before the first write
        if o["status"] == "created":
            if payment.get("amount") is not None and int(payment["amount"]) != int(o["amount"]):
                print("amount mismatch", code, payment.get("amount"), o["amount"])
                return o
            upd = {"status": "paid", "paidAt": now(), "rzpPaymentId": payment.get("id"), "method": payment.get("method")}
            t.update(ref, upd)
            if csnap is not None and csnap.exists:
                if csnap.to_dict().get("multi"):
                    t.update(cref, {"uses": firestore.Increment(1), "usedAt": now()})
                else:
                    t.update(cref, {"used": True, "usedOrder": code, "usedAt": now()})
            o.update(upd)
        return o
    return tx(db().transaction())


# ------------------------------------------------------------------ 2. confirm payment (from the browser)
@https_fn.on_call(cors=CORS, secrets=[RZP_KEY_SECRET])
def confirm_payment(req: https_fn.CallableRequest):
    uid, _ = need_user(req, verified=False)
    d = req.data or {}
    code, pay_id, sig = d.get("orderCode", ""), d.get("razorpay_payment_id", ""), d.get("razorpay_signature", "")
    snap = db().collection("orders").document(code).get()
    if not snap.exists or snap.get("uid") != uid:
        raise err("NOT_FOUND", "Order not found.")
    o = snap.to_dict()
    expect = hmac.new(RZP_KEY_SECRET.value.encode(), f"{o['rzpOrderId']}|{pay_id}".encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expect, sig or ""):
        raise err("PERMISSION_DENIED", "Payment could not be verified. If money was debited, it will be confirmed automatically in a few minutes.")
    p = rzp("GET", f"/payments/{pay_id}")
    if p.get("order_id") != o["rzpOrderId"]:
        raise err("PERMISSION_DENIED", "Payment does not belong to this order.")
    if p.get("status") == "authorized":
        p = rzp("POST", f"/payments/{pay_id}/capture", json={"amount": o["amount"], "currency": "INR"})
    if p.get("status") != "captured":
        raise err("FAILED_PRECONDITION", "Payment is not complete yet. If money was debited, it will be confirmed automatically.")
    o = mark_paid(code, p) or o
    return public_order(o)


# ------------------------------------------------------------------ 2b. Razorpay webhook (backup if the browser closed)
@https_fn.on_request(secrets=[RZP_WEBHOOK_SECRET, RZP_KEY_SECRET])
def razorpay_webhook(req: https_fn.Request) -> https_fn.Response:
    body = req.get_data()
    sig = req.headers.get("X-Razorpay-Signature", "")
    expect = hmac.new(RZP_WEBHOOK_SECRET.value.encode(), body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expect, sig):
        return https_fn.Response("bad signature", status=400)
    ev = json.loads(body or b"{}")
    kind = ev.get("event", "")
    pay = (((ev.get("payload") or {}).get("payment") or {}).get("entity")) or {}
    code = (pay.get("notes") or {}).get("orderCode")
    if not code and pay.get("order_id"):
        q = list(db().collection("orders").where("rzpOrderId", "==", pay["order_id"]).limit(1).stream())
        code = q[0].id if q else None
    if not code:
        return https_fn.Response("ok")
    if kind in ("payment.captured", "order.paid") and pay.get("status") == "captured":
        mark_paid(code, pay)
    elif kind == "payment.authorized":
        try:
            o = db().collection("orders").document(code).get().to_dict() or {}
            if o.get("status") == "created":
                p = rzp("POST", f"/payments/{pay['id']}/capture", json={"amount": o["amount"], "currency": "INR"})
                if p.get("status") == "captured":
                    mark_paid(code, p)
        except Exception:
            traceback.print_exc()
    elif kind.startswith("refund.") and (((ev.get("payload") or {}).get("refund") or {}).get("entity") or {}).get("status") == "processed":
        db().collection("orders").document(code).update({"status": "refunded", "refundedAt": now()})
    return https_fn.Response("ok")


# ------------------------------------------------------------------ 3. WhatsApp webhook
def wa_send(to, text):
    try:
        r = requests.post(f"{GRAPH}/{WA_PHONE_NUMBER_ID.value}/messages", timeout=15,
                          headers={"Authorization": f"Bearer {WA_TOKEN.value}"},
                          json={"messaging_product": "whatsapp", "to": to, "type": "text",
                                "text": {"preview_url": True, "body": text}})
        if r.status_code >= 400:
            print("whatsapp send error", r.status_code, r.text[:500])
        db().collection("waMessages").add({"waId": to, "direction": "out", "text": text, "at": now(),
                                           "ok": r.status_code < 400})
    except Exception:
        traceback.print_exc()


def handle_code(wa_id, code, key):
    ref = db().collection("orders").document(code)

    @firestore.transactional
    def tx(t):
        snap = ref.get(transaction=t)
        if not snap.exists:
            return "missing", None
        o = snap.to_dict()
        if o["status"] == "created":
            return "unpaid", o
        if o["status"] == "refunded":
            return "refunded", o
        if o.get("waId") and o["waId"] != wa_id:
            return "other_number", o
        if o.get("waId") != wa_id and (key or "").upper() != (o.get("waKey") or "").upper():
            return "need_key", o
        if o["status"] == "paid" or not o.get("waId"):
            phone = fmt_phone(wa_id)
            upd = {"status": "verified", "waId": wa_id, "phone": phone, "verifiedAt": now(),
                   "fingerprint": stamping.fingerprint(code, o["email"], phone)}
            t.update(ref, upd)
            o.update(upd)
            return "verified", o
        return "again", o
    return tx(db().transaction())


def offer_phone_taken(wa_id, code):
    """₹9 offer (2026-12-08): one per WhatsApp number. Returns (order, code of the offer order this number
    already unlocked) when this paid offer order must not be unlocked, else (None, None)."""
    snap = db().collection("orders").document(code).get()
    o = snap.to_dict() if snap.exists else None
    if not o or o.get("status") != "paid" or o.get("waId"):
        return None, None
    if not (PRODUCTS.get(o.get("productId"), {}).get("offer") or {}).get("one_per_phone"):
        return None, None
    for d in db().collection("orders").where("waId", "==", wa_id).stream():
        x = d.to_dict() or {}
        if d.id != code and x.get("productId") == o["productId"] and x.get("status") == "verified":
            return o, d.id
    return None, None


def refund_duplicate_offer(o, code, dup):
    """Refund a second ₹9 offer order from the same WhatsApp number, automatically."""
    ref = db().collection("orders").document(code)
    try:
        rzp("POST", f"/payments/{o['rzpPaymentId']}/refund", json={"notes": {"reason": f"offer already claimed ({dup})"}})
        ref.update({"status": "refunded", "refundedAt": now(), "refundReason": f"offer already claimed by this number ({dup})"})
        money = "Your ₹9 is being refunded to the same account (it usually shows within 5–7 days)."
    except Exception:
        traceback.print_exc()
        ref.update({"offerDuplicateOf": dup})
        money = "We'll refund your ₹9 within a few days."
    return (f"This WhatsApp number has already claimed the ₹9 offer (order {dup}). The offer is one per person, "
            f"so order {code} can't be unlocked. {money}\n— HOW COME")


def reply_for(state, o, code):
    site = SITE.value
    if state == "missing":
        return (f"Sorry, we couldn't find order {code}. Please check the code on your payment screen or in My Purchases "
                f"on {site}/purchases and send it again.")
    if state == "unpaid":
        return (f"Order {code} is not paid yet. If money was debited, please wait 5 minutes and send the code again. "
                "If it still doesn't work, email howcomepsc@hotmail.com with your order code.")
    if state == "refunded":
        return f"Order {code} was refunded, so it can't be unlocked. Email howcomepsc@hotmail.com if this is a mistake."
    if state == "need_key":
        return (f"To unlock order {code}, please tap the \"Get your PDF on WhatsApp\" button in My Purchases on {site}/purchases "
                "and send the message it fills in (it has a short security key after the # sign).")
    if state == "other_number":
        return (f"Order {code} is already linked to another WhatsApp number. Please send the code from that number, "
                "or email howcomepsc@hotmail.com for help.")
    first = (o.get("name") or "").split(" ")[0]
    head = f"✅ Verified! Hi {first}," if state == "verified" else f"Hi {first},"
    prod = PRODUCTS.get(o.get("productId"), {})
    up = prod.get("update_price")
    if not prod.get("free_next_update"):   # only the ₹699 pack gets a free next update (2026-12-04)
        tg = upgrade_targets(prod)
        extra = ((f"🔄 When a new edition comes out, you can update your copy for just ₹{up}.\n" if up else "")
                 + ("⬆️ Want more? From My Purchases you can upgrade by paying only the difference: "
                    + " or ".join(f"{PRODUCTS[t]['short']} for ₹{int(PRODUCTS[t]['price']) - int(prod['price'])}" for t in tg) + ".\n"
                    if tg else "") + "\n")
        extra = "" if extra == "\n" else extra
    elif not o.get("amount"):
        extra = f"🎁 This edition is our free gift to you. Every new update is just ₹{up}.\n\n"
    else:
        extra = f"🎁 Your next update is FREE, then just ₹{up} per update.\n\n"
    return (f"{head} your HOW COME {prod.get('short', 'PSC PYQ Pack')} (order {code}) is ready.\n\n"
            f"📥 Download your personal books here:\n{site}/purchases\n"
            f"(sign in with {o.get('email')})\n\n"
            "🔒 Your name, email and this phone number are printed on every page. Please don't share your copy.\n"
            + extra +
            "ഡൗൺലോഡ് ചെയ്യാൻ മുകളിലെ ലിങ്ക് തുറക്കുക. എല്ലാ ആശംസകളും! 💪\n— HOW COME")


@https_fn.on_request(secrets=[WA_TOKEN, WA_APP_SECRET, RZP_KEY_SECRET], memory=options.MemoryOption.MB_512)
def whatsapp_webhook(req: https_fn.Request) -> https_fn.Response:
    if req.method == "GET":
        if req.args.get("hub.mode") == "subscribe" and req.args.get("hub.verify_token") == WA_VERIFY_TOKEN.value:
            return https_fn.Response(req.args.get("hub.challenge", ""))
        return https_fn.Response("forbidden", status=403)
    body = req.get_data()
    sig = req.headers.get("X-Hub-Signature-256", "")
    expect = "sha256=" + hmac.new(WA_APP_SECRET.value.encode(), body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expect, sig):
        return https_fn.Response("bad signature", status=400)
    ev = json.loads(body or b"{}")
    for entry in ev.get("entry", []):
        for ch in entry.get("changes", []):
            val = ch.get("value") or {}
            names = {c.get("wa_id"): (c.get("profile") or {}).get("name") for c in val.get("contacts", [])}
            for m in val.get("messages", []):
                try:
                    wa_id, mid = m.get("from"), m.get("id")
                    text = ((m.get("text") or {}).get("body") or ((m.get("button") or {}).get("text")) or
                            (((m.get("interactive") or {}).get("button_reply") or {}).get("title")) or "")
                    try:
                        db().collection("waMessages").document(mid).create(
                            {"waId": wa_id, "profileName": names.get(wa_id), "direction": "in", "type": m.get("type"),
                             "text": text, "at": now(), "unread": True})
                    except Exception:
                        continue   # already handled (Meta retries)
                    mm = CODE_RE.search(text)
                    if mm:
                        code = f"HC-{mm.group(1)}"
                        km = KEY_RE.search(text)
                        dup_o, dup = offer_phone_taken(wa_id, code)
                        if dup:
                            wa_send(wa_id, refund_duplicate_offer(dup_o, code, dup))
                            continue
                        state, o = handle_code(wa_id, code, km.group(1) if km else "")
                        wa_send(wa_id, reply_for(state, o, code))
                        continue
                    cref = db().collection("waContacts").document(wa_id)
                    c = cref.get().to_dict() or {}
                    last = c.get("lastAutoReply")
                    if not last or (now() - last).total_seconds() > 12 * 3600:
                        wa_send(wa_id, "Thanks for messaging HOW COME! 🙏\n\nBought a book? Send your order code (for example "
                                       "HC-12345) and we'll unlock your download.\n\nFor anything else, type your question "
                                       "here and we'll reply soon.")
                        cref.set({"lastAutoReply": now(), "profileName": names.get(wa_id)}, merge=True)
                except Exception:
                    traceback.print_exc()
    return https_fn.Response("ok")


# ------------------------------------------------------------------ 4. purchases + downloads
@https_fn.on_call(cors=CORS)
def list_purchases(req: https_fn.CallableRequest):
    uid, _ = need_user(req, verified=False)
    orders = [d.to_dict() for d in db().collection("orders").where("uid", "==", uid).stream()]
    orders = [o for o in orders if o.get("status") in PAID_STATES + ("refunded",)]
    orders.sort(key=lambda o: o.get("createdAt") or now(), reverse=True)
    return {"orders": [public_order(o) for o in orders]}


def token_url(bucket, blob, token):
    return (f"https://firebasestorage.googleapis.com/v0/b/{bucket.name}/o/{quote(blob.name, safe='')}"
            f"?alt=media&token={token}")


@https_fn.on_call(cors=CORS, memory=options.MemoryOption.GB_4, timeout_sec=900, concurrency=1, max_instances=20)
def get_download_link(req: https_fn.CallableRequest):
    uid, _ = need_user(req)   # confirmed email required (gift accounts prove their email here, 2026-12-01)
    d = req.data or {}
    code, book_id = d.get("orderCode", ""), d.get("bookId", "")
    snap = db().collection("orders").document(code).get()
    if not snap.exists or snap.get("uid") != uid:
        raise err("NOT_FOUND", "Order not found.")
    o = snap.to_dict()
    if o["status"] != "verified":
        raise err("FAILED_PRECONDITION", "Send your order code to our WhatsApp first, so we can print your phone number on your copy.")
    prod = PRODUCTS[o["productId"]]
    if book_id == "letter":
        fname = f"00 Thank You Letter - {code}.pdf"
        book = None
    else:
        book = next((b for b in order_books(o) if b["id"] == book_id), None)
        if not book:
            raise err("NOT_FOUND", "Book not found.")
        fname = book["file"]
    bucket = storage.bucket()
    path = f"stamped/{code}/{fname}"
    blob = bucket.blob(path)
    if blob.exists():
        blob.reload()
        tok = (blob.metadata or {}).get("firebaseStorageDownloadTokens")
        if tok:
            return {"url": token_url(bucket, blob, tok.split(",")[0]), "fileName": fname}

    t0 = time.time()
    with tempfile.TemporaryDirectory() as tmp:
        out = os.path.join(tmp, "out.pdf")
        b = {"name": o["name"], "email": o["email"], "phone": o["phone"], "order_id": code,
             "fingerprint": o.get("fingerprint") or stamping.fingerprint(code, o["email"], o["phone"])}
        if book is None:
            paid = o.get("paidAt") or now()
            b.update(paid_on=paid.astimezone(datetime.timezone(datetime.timedelta(hours=5, minutes=30))).strftime("%d %b %Y"),
                     amount=o["amount"] // 100, payment_id=o.get("rzpPaymentId") or o.get("paymentRef"), upgrade_from=o.get("upgradeFrom"),
                     method=o.get("method"))   # direct UPI sales (2026-12-01)
            stamping.letter(b, dict(prod, books=order_books(o)), out)
        else:
            src = os.path.join(tmp, "src.pdf")
            # a book shared with another product points at that product's master copy (no second upload)
            master = bucket.blob("masters/" + (book.get("master") or f"{o['productId']}/{fname}"))
            if not master.exists():
                print("missing master", master.name)
                raise err("UNAVAILABLE", "This book is being updated. Please try again later or contact us.")
            master.download_to_filename(src)
            stamping.stamp(src, out, b)
            os.remove(src)
        tok = str(uuid.uuid4())
        blob.metadata = {"firebaseStorageDownloadTokens": tok, "order": code}
        blob.content_disposition = f'attachment; filename="{fname}"'
        blob.upload_from_filename(out, content_type="application/pdf")
    db().collection("orders").document(code).collection("downloads").add(
        {"bookId": book_id, "at": now(), "seconds": round(time.time() - t0, 1)})
    return {"url": token_url(bucket, blob, tok), "fileName": fname}


# ------------------------------------------------------------------ housekeeping
@scheduler_fn.on_schedule(schedule="every day 03:30", timezone=scheduler_fn.Timezone("Asia/Kolkata"))
def cleanup_stamped(event: scheduler_fn.ScheduledEvent) -> None:
    cutoff = now() - datetime.timedelta(hours=48)
    n = 0
    for blob in storage.bucket().list_blobs(prefix="stamped/"):
        if blob.time_created and blob.time_created < cutoff:
            blob.delete()
            n += 1
    print("deleted stamped copies:", n)


# ------------------------------------------------------------------ daily mock reminder (2026-12-06)
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
DEAD_TOKEN_CODES = ("UNREGISTERED", "SENDER_ID_MISMATCH", "registration-token-not-registered",
                    "invalid-registration-token", "invalid-argument")


def todays_mock():
    """Today's daily mock from <site>/mock-schedule.json (written at build time from modelPapers.json)."""
    today = datetime.datetime.now(IST).date().isoformat()
    try:
        r = requests.get(f"{SITE.value}/mock-schedule.json", timeout=20)
        r.raise_for_status()
        mocks = r.json()
    except Exception as e:
        print("mock-schedule.json not readable:", e)
        return None
    for m in mocks:
        if str(m.get("publishedAt", ""))[:10] == today:
            return m
    return None


def reminder_text(m):
    topics = m.get("topics") or []
    if len(topics) >= 3:
        about = f"{topics[0]}, {topics[1]} & more"
    elif topics:
        about = " & ".join(topics)
    else:
        about = "PSC English"
    title = f"📝 Free Mock Test #{m['mockNumber']} is live!"
    body = (f"Today: {about} · {m.get('questions', 10)} questions, {m.get('minutes', 15)} min.\n"
            "ഇന്നത്തെ mock test ഇപ്പോൾ തന്നെ എഴുതൂ!")
    return title, body


@scheduler_fn.on_schedule(schedule="every day 19:00", timezone=scheduler_fn.Timezone("Asia/Kolkata"),
                          timeout_sec=540, memory=options.MemoryOption.MB_512)
def daily_mock_reminder(event: scheduler_fn.ScheduledEvent) -> None:
    m = todays_mock()
    if not m:
        print("No daily mock for today - nothing sent.")
        return
    # Once per mock, even if the job runs twice.
    log = db().collection("pushLog").document(m["id"])
    try:
        log.create({"startedAt": now(), "mockId": m["id"]})
    except Exception:
        print("Already sent for", m["id"])
        return

    owners = {}   # token -> [uid, ...]
    for snap in db().collection("users").select(["fcmTokens"]).stream():
        for t in (snap.to_dict() or {}).get("fcmTokens") or []:
            if t:
                owners.setdefault(t, []).append(snap.id)
    tokens = list(owners)
    title, body = reminder_text(m)
    url = f"/mock?paper={m['id']}"
    # Data-only message: shown by the website's service worker (firebase-messaging-sw.js) or, in the
    # Play Store app 3.1+, by PushService.java - so it never appears twice.
    data = {"title": title, "body": body, "url": url}

    sent = failed = removed = 0
    for i in range(0, len(tokens), 500):
        batch = tokens[i:i + 500]
        msg = messaging.MulticastMessage(
            tokens=batch, data=data,
            android=messaging.AndroidConfig(priority="high", ttl=datetime.timedelta(hours=5)),
            webpush=messaging.WebpushConfig(headers={"Urgency": "high", "TTL": str(5 * 3600)},
                                            fcm_options=messaging.WebpushFCMOptions(link=f"{SITE.value}{url}")),
        )
        res = messaging.send_each_for_multicast(msg)
        for tok, r in zip(batch, res.responses):
            if r.success:
                sent += 1
                continue
            failed += 1
            code = getattr(r.exception, "code", "") or ""
            if any(c.lower() in str(code).lower() for c in DEAD_TOKEN_CODES):
                for uid in owners[tok]:
                    db().collection("users").document(uid).update({"fcmTokens": firestore.ArrayRemove([tok])})
                removed += 1
    log.set({"title": title, "body": body, "devices": len(tokens), "sent": sent, "failed": failed,
             "removedDeadDevices": removed, "finishedAt": now()}, merge=True)
    print(f"{m['id']}: {sent} sent, {failed} failed, {removed} dead devices removed (of {len(tokens)})")


# ------------------------------------------------------------------ daily mock -> Telegram channel polls (2026-12-30)
def tg_post(method, body):
    """One Telegram call. Waits and tries again when Telegram says we are posting too fast."""
    for _ in range(3):
        res = requests.post(f"https://api.telegram.org/bot{TG_QUIZ_TOKEN.value}/{method}", timeout=30,
                            json={"chat_id": TG_CHANNEL, **body})
        if res.status_code != 429:
            break
        time.sleep(min(int((res.json().get("parameters") or {}).get("retry_after", 30)), 60) + 1)
    if not res.ok:
        raise RuntimeError(f"Telegram {method} failed: {res.status_code} {res.text[:300]}")


def mock_messages(m):
    """The day's messages in order, from <site>/telegram-polls/<id>.json (scripts/telegram-polls.mjs)."""
    msgs = [("sendMessage", {"text": m["opening"]})]
    for p in m["polls"]:
        body = {"question": p["question"], "options": [{"text": o} for o in p["options"]], "type": "quiz",
                "correct_option_ids": [p["correct"]], "explanation": p["explanation"], "is_anonymous": True,
                "disable_notification": True}   # only the opening message rings the phone
        if p.get("description"):
            body["description"] = p["description"]
        msgs.append(("sendPoll", body))
    msgs.append(("sendMessage", {"text": m["closing"], "link_preview_options": {"is_disabled": True},
                                 "disable_notification": True}))
    return msgs


def post_todays_polls(prefix):
    """Post <prefix>-<today> to the channel, once. A repeat run carries on from the last message sent."""
    mock_id = f"{prefix}-{datetime.datetime.now(IST).date().isoformat()}"
    r = requests.get(f"{SITE.value}/telegram-polls/{mock_id}.json", timeout=20)
    if r.status_code == 404 or "json" not in r.headers.get("content-type", ""):
        print("No Telegram polls for", mock_id, "- nothing posted.")
        return
    r.raise_for_status()
    msgs = mock_messages(r.json())

    ref = db().collection("telegramLog").document(mock_id)
    try:
        ref.create({"sent": 0, "updatedAt": now()})
        start = 0
    except AlreadyExists:
        log = ref.get().to_dict() or {}
        start = log.get("sent", 0)
        if start >= len(msgs) or now() - log["updatedAt"] < datetime.timedelta(minutes=5):
            print("Already posted or being posted:", mock_id)
            return
    for i in range(start, len(msgs)):
        tg_post(*msgs[i])
        ref.set({"sent": i + 1, "updatedAt": now()}, merge=True)
        if i < len(msgs) - 1:
            time.sleep(4)
    print(f"{mock_id}: {len(msgs) - start} messages posted to {TG_CHANNEL}")


# 5 minutes after the mock goes live. If a run fails, it is tried again.
@scheduler_fn.on_schedule(schedule="every day 19:05", timezone=scheduler_fn.Timezone("Asia/Kolkata"),
                          timeout_sec=300, secrets=[TG_QUIZ_TOKEN], retry_count=3, min_backoff_seconds=360)
def daily_mock_polls(event: scheduler_fn.ScheduledEvent) -> None:
    post_todays_polls("HC-DAILY")


# 10:30 AM. The 10:45 run posts only if the 10:30 one did not (a set never goes out twice).
@scheduler_fn.on_schedule(schedule="30,45 10 * * *", timezone=scheduler_fn.Timezone("Asia/Kolkata"),
                          timeout_sec=300, secrets=[TG_QUIZ_TOKEN], retry_count=3, min_backoff_seconds=360)
def daily_mock_revision(event: scheduler_fn.ScheduledEvent) -> None:
    post_todays_polls("REVISION")


# ------------------------------------------------------------------ keralapsc.gov.in uploads -> Telegram channel (2026-12-31)
# Every 30 minutes, 7 AM to 9:30 PM. The very first run only records what is already on the PSC pages and posts nothing.
PSC_MAX_POSTS = 15   # in one run; the rest go out in the next run


@scheduler_fn.on_schedule(schedule="*/30 7-21 * * *", timezone=scheduler_fn.Timezone("Asia/Kolkata"),
                          timeout_sec=600, max_instances=1, secrets=[TG_QUIZ_TOKEN])
def psc_updates(event: scheduler_fn.ScheduledEvent) -> None:
    ref = db().collection("telegramLog").document("psc-updates")
    log = ref.get().to_dict() or {}
    new, quiet, read, problems = psc_feed.collect(log.get("seen") or [], log.get("pages") or [],
                                                  today=datetime.datetime.now(IST).date())
    if read:
        ref.set({"pages": firestore.ArrayUnion(read), "checkedAt": now(),
                 **({"seen": firestore.ArrayUnion(quiet)} if quiet else {})}, merge=True)
    posted = 0
    for item in new[:PSC_MAX_POSTS]:
        try:
            # Only new notifications ring the phone.
            tg_post("sendMessage", {"text": psc_feed.message(item), "parse_mode": "HTML",
                                    "link_preview_options": {"is_disabled": True},
                                    "disable_notification": item["kind"] != "New Notification"})
        except Exception as e:   # not marked as seen, so the next run tries it again
            problems.append(f"{item['title'][:80]}: {e}")
            continue
        ref.set({"seen": firestore.ArrayUnion(item["ids"])}, merge=True)
        posted += 1
        time.sleep(4)
    print(f"PSC updates: {posted} posted, {len(new) - posted} waiting, {len(quiet)} recorded only, {len(read)} pages read")
    if problems:
        raise RuntimeError("PSC updates problems: " + " | ".join(problems))


# ------------------------------------------------------------------ question report -> Telegram (2026-12-15)
# The app's "Report this question" button writes to questionReports, or to errorLogs (context "question-report")
# when the security rules refuse questionReports. Either way the owner gets one Telegram message per report.
def tg_esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def report_text(r):
    paper = r.get("paperId") or "?"
    qno = r.get("questionNumber")
    lines = [f"🚩 <b>Question reported</b> — {tg_esc(paper)}{f' · Q{tg_esc(qno)}' if qno else ''}",
             f"<b>Reason:</b> {tg_esc(r.get('reason') or '-')}"]
    note = (r.get("note") or "").strip()
    if note:
        lines.append(f"<b>Note:</b> {tg_esc(note[:1000])}")
    lines.append(f"<b>Question ID:</b> <code>{tg_esc(r.get('questionId') or '-')}</code>")
    if r.get("url"):
        lines.append(f"<b>Page:</b> {tg_esc(r['url'])}")
    lines.append(f"<b>User:</b> <code>{tg_esc(r.get('userId') or 'not signed in')}</code>")
    lines.append(datetime.datetime.now(IST).strftime("%d %b %Y, %I:%M %p IST"))
    return "\n".join(lines)


def tg_send_report(r, doc_path):
    chat = TG_CHAT.value
    if not chat:
        print("TELEGRAM_ADMIN_CHAT_ID not set - report not sent:", doc_path)
        return
    text = report_text(r) + f"\n<i>{tg_esc(doc_path)}</i>"
    res = requests.post(f"https://api.telegram.org/bot{TG_TOKEN.value}/sendMessage", timeout=20,
                        json={"chat_id": chat, "text": text, "parse_mode": "HTML",
                              "disable_web_page_preview": True})
    if not res.ok:
        print("Telegram send failed:", res.status_code, res.text[:300])
        res.raise_for_status()


@firestore_fn.on_document_created(document="questionReports/{reportId}", secrets=[TG_TOKEN])
def question_report_alert(event: firestore_fn.Event[firestore_fn.DocumentSnapshot]) -> None:
    if event.data is None:
        return
    tg_send_report(event.data.to_dict() or {}, f"questionReports/{event.params['reportId']}")


@firestore_fn.on_document_created(document="errorLogs/{logId}", secrets=[TG_TOKEN])
def question_report_fallback_alert(event: firestore_fn.Event[firestore_fn.DocumentSnapshot]) -> None:
    if event.data is None:
        return
    r = event.data.to_dict() or {}
    if r.get("context") != "question-report":
        return   # an ordinary app error log
    tg_send_report(r, f"errorLogs/{event.params['logId']}")
