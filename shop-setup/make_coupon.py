"""Make a one-time coupon code for the howcome.in store (2026-12-06).
The code works once: it is marked used as soon as an order with it is paid.
Usage:  make_coupon.py CODE AMOUNT_OFF [PRODUCT_ID or "any"] [buyer email or "anyone"]
With no arguments it asks the questions."""
import os, sys, datetime, json
import firebase_admin
from firebase_admin import credentials, firestore
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE)
firebase_admin.initialize_app(credentials.Certificate(os.path.join(APP, "scripts", "serviceAccountKey.json")))
db = firestore.client()
PRODUCTS = json.load(open(os.path.join(APP, "functions", "products.json"), encoding="utf-8"))

a = sys.argv[1:] + [None] * 4
code = (a[0] or input("Coupon code (e.g. GOKUL100): ")).strip().upper().replace(" ", "")
off = int(a[1] or input("Rupees off: ").strip())
print("Products:", ", ".join(PRODUCTS))
pid = (a[2] or input("Only for which product id? (Enter = any): ").strip() or "any").strip()
email = (a[3] or input("Only for which buyer email? (Enter = anyone): ").strip() or "anyone").strip().lower()
if pid != "any" and pid not in PRODUCTS:
    raise SystemExit(f"Unknown product id {pid}")
ref = db.collection("coupons").document(code)
if ref.get().exists:
    raise SystemExit(f"Coupon {code} already exists - pick another code.")
ref.set({"amountOff": off, "productIds": [] if pid == "any" else [pid], "email": None if email == "anyone" else email,
         "used": False, "createdAt": datetime.datetime.now(datetime.timezone.utc)})
print(f"\nCoupon {code} created: Rs {off} off" + ("" if pid == "any" else f" {PRODUCTS[pid]['short']}")
      + ("" if email == "anyone" else f", only for {email}") + ". Works once.")
