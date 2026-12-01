"""Give the 699 pack free to first-edition buyers (2026-12-01).
List the members in 'FREE MEMBERS.txt', one per line:   email, phone, Name as it should be printed
(phone = their WhatsApp number; name optional - if left out, the name on their howcome.in account is used).
For each member this:
  - creates their howcome.in account if they don't have one yet (they set their own password with "Forgot password?"),
  - creates a FREE order (₹0, gift) that only that WhatsApp number can unlock.
The member proves both details themselves: the email (by setting a password / confirming the link sent to it)
and the phone (by tapping "Get your PDF on WhatsApp" in My Purchases - it must come from the number listed here)."""
import os, sys, re, csv, secrets, datetime
import firebase_admin
from firebase_admin import credentials, firestore, auth
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE)
firebase_admin.initialize_app(credentials.Certificate(os.path.join(APP, "scripts", "serviceAccountKey.json")))
db = firestore.client()
PID = "pyq-pack-2026"; KEY_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
LIST = os.path.join(HERE, "FREE MEMBERS.txt"); LEDGER = os.path.join(HERE, "free_members_given.csv")


def wa(phone):
    d = re.sub(r"\D", "", phone or "")
    if len(d) == 10: d = "91" + d
    if len(d) == 11 and d.startswith("0"): d = "91" + d[1:]
    return d if len(d) == 12 and d.startswith("91") else None


rows = []
for n, line in enumerate(open(LIST, encoding="utf-8"), 1):
    line = line.strip()
    if not line or line.startswith("#"): continue
    parts = [x.strip() for x in line.split(",")]
    email = parts[0].lower(); phone = parts[1] if len(parts) > 1 else ""; name = ", ".join(parts[2:]).strip()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        print(f"line {n}: '{parts[0]}' doesn't look like an email - skipped"); continue
    if phone and not wa(phone):
        print(f"line {n}: phone '{phone}' doesn't look like an Indian mobile number - skipped"); continue
    rows.append((email, phone, name))
if not rows:
    sys.exit("No members in FREE MEMBERS.txt yet. Add lines like:  anu@gmail.com, 9876543210, Anu Mathew")

done, newacc = [], []
for email, phone, name in rows:
    try:
        u = auth.get_user_by_email(email)
    except auth.UserNotFoundError:
        nm0 = name or email.split("@")[0]
        u = auth.create_user(email=email, email_verified=False, display_name=nm0, password=secrets.token_urlsafe(18))
        db.collection("users").document(u.uid).set({"name": nm0, "district": "", "email": email,
            "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat(), "pinnedExams": [], "isPaid": False})
        newacc.append(email)
    owned = [d.to_dict() for d in db.collection("orders").where("uid", "==", u.uid).where("productId", "==", PID).stream()]
    if any(o.get("status") in ("paid", "verified") for o in owned):
        print(f"already has it      {email}"); continue
    nm = name or u.display_name or email.split("@")[0]
    nm = nm.title() if nm.isascii() else nm
    while True:
        code = f"HC-{secrets.randbelow(90000) + 10000}"
        ref = db.collection("orders").document(code)
        if not ref.get().exists: break
    t = datetime.datetime.now(datetime.timezone.utc)
    o = {"code": code, "uid": u.uid, "productId": PID, "amount": 0, "currency": "INR", "status": "paid",
         "name": nm, "email": email, "phone": None, "waId": None, "rzpOrderId": None, "rzpPaymentId": None,
         "method": "gift-first-edition", "createdAt": t, "paidAt": t,
         "waKey": "".join(secrets.choice(KEY_CHARS) for _ in range(5))}
    w = wa(phone)
    if w:
        o["waId"] = w   # expected number: the WhatsApp step must come from this number (status stays 'paid' until it does)
    ref.create(o)
    done.append((email, nm, phone, code))
    print(f"GIVEN  {code}  {nm}  <{email}>  WhatsApp {('+' + w) if w else 'any number'}"
          + ("   [new account]" if email in newacc else ""))
if done:
    new = not os.path.exists(LEDGER)
    with open(LEDGER, "a", newline="", encoding="utf-8") as f:
        wr = csv.writer(f)
        if new: wr.writerow(["date", "email", "name", "phone", "order"])
        for e, n_, p, c in done: wr.writerow([datetime.date.today().isoformat(), e, n_, p, c])
print(f"\nGiven now: {len(done)}   New accounts made: {len(newacc)}")
if newacc:
    print("New accounts: these members open howcome.in > Login > 'Forgot password?', type their email, and set a password from the email they get.")
print("Then: sign in on howcome.in > My Purchases > confirm email if asked > 'Get your PDF on WhatsApp' (from the listed number) > download.")
