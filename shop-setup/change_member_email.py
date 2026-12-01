"""Change a gift member's email (2026-12-01): moves their free order to the new email.
If the new email has no howcome.in account, the account made for the old email is renamed to it.
If the new email already has an account, the order moves to that account (the unused old account is disabled)."""
import os, sys
import firebase_admin
from firebase_admin import credentials, firestore, auth
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE)
firebase_admin.initialize_app(credentials.Certificate(os.path.join(APP, "scripts", "serviceAccountKey.json")))
db = firestore.client()
old = input("OLD email: ").strip().lower(); new = input("NEW email: ").strip().lower()
u_old = auth.get_user_by_email(old)
orders = [d for d in db.collection("orders").where(filter=firestore.FieldFilter("uid", "==", u_old.uid)).stream()]
try:
    u_new = auth.get_user_by_email(new)
except auth.UserNotFoundError:
    u_new = None
if u_new is None:
    auth.update_user(u_old.uid, email=new, email_verified=False)
    db.collection("users").document(u_old.uid).set({"email": new}, merge=True)
    uid = u_old.uid; print(f"Account renamed: {old} -> {new}")
else:
    uid = u_new.uid
    if not any(d.to_dict().get("status") in ("paid", "verified") for d in db.collection("orders").where(filter=firestore.FieldFilter("uid", "==", uid)).stream()):
        auth.update_user(u_old.uid, disabled=True)
    print(f"{new} already has an account - moving the order there")
for d in orders:
    o = d.to_dict()
    if o.get("productId") != "pyq-pack-2026": continue
    upd = {"uid": uid, "email": new}
    if o.get("phone"):
        import importlib.util
        spec = importlib.util.spec_from_file_location("stamping", os.path.join(APP, "functions", "stamping.py"))
        st = importlib.util.module_from_spec(spec); spec.loader.exec_module(st)
        upd["fingerprint"] = st.fingerprint(o["code"], new, o["phone"])
    d.reference.update(upd); print(f"Order {o['code']} now belongs to {new}")
for fn in ("FREE MEMBERS.txt", "free_members_given.csv"):
    p = os.path.join(HERE, fn)
    if os.path.exists(p):
        s = open(p, encoding="utf-8").read()
        if old in s: open(p, "w", encoding="utf-8").write(s.replace(old, new)); print(f"Updated {fn}")
print("Done.")
