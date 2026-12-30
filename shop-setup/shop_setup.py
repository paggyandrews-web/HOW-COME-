"""HOW COME shop - one-time setup, deploy and book upload (run through the .bat files in this folder)."""
import json, os, re, secrets, subprocess, sys

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FN = os.path.join(APP, "functions")
BOOKS = os.path.join(os.path.dirname(APP), "COMBINED PDF", "FULL PAPERS- 699")
WIN = os.name == "nt"
VENV_PY = os.path.join(FN, "venv", "Scripts" if WIN else "bin", "python.exe" if WIN else "python")
FB = "npx -y firebase-tools@15.37.0"   # pinned 2026-12-03: 15.38.1 fails Python discovery on Windows ("fetch failed")


def run(cmd, cwd=APP):
    print("\n> " + cmd)
    return subprocess.call(cmd, shell=True, cwd=cwd)


def pause(msg="Press Enter to continue..."):
    try:
        input(msg)
    except EOFError:
        pass


def ensure_venv():
    if not os.path.exists(VENV_PY):
        print("Creating the Python environment for the server code (first time only, 2-3 minutes)...")
        # The server runs on Python 3.12 at Google, so build the local environment with 3.12 too.
        py312 = "py -3.12" if WIN else "python3.12"
        if subprocess.call(f"{py312} --version", shell=True) != 0:
            if WIN:
                import webbrowser
                webbrowser.open("https://www.python.org/downloads/release/python-31210/")
            sys.exit("\nPython 3.12 is needed for the shop server (you can keep your other Python too).\n"
                     "Install it from the page that just opened (Windows installer 64-bit), then run this again.")
        if run(f'{py312} -m venv venv', cwd=FN):
            sys.exit("Could not create the Python environment.")
    if run(f'"{VENV_PY}" -m pip install --quiet --upgrade pip', cwd=FN) or \
       run(f'"{VENV_PY}" -m pip install --quiet -r requirements.txt', cwd=FN):
        sys.exit("Installing the server libraries failed. Check your internet and run again.")


def write_env():
    path = os.path.join(FN, ".env")
    cur = {}
    if os.path.exists(path):
        for line in open(path, encoding="utf-8"):
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.strip().split("=", 1)
                cur[k] = v
    print("\n--- Settings (these are NOT secret) ---")

    def ask(key, label, check=None, default=""):
        old = cur.get(key) or default
        while True:
            v = input(f"{label}{f' [{old}]' if old else ''}: ").strip() or old
            if not check or re.fullmatch(check, v):
                cur[key] = v
                return
            print("   That doesn't look right, please check and type it again.")
    ask("RAZORPAY_KEY_ID", "Razorpay Key ID (starts with rzp_test_ or rzp_live_)", r"rzp_(test|live)_[A-Za-z0-9]+")
    ask("WHATSAPP_PHONE_NUMBER_ID", "WhatsApp 'Phone number ID' (digits, from Meta > WhatsApp > API Setup)", r"\d{8,20}")
    cur.setdefault("WHATSAPP_VERIFY_TOKEN", "howcome-" + secrets.token_hex(12))
    cur.setdefault("WHATSAPP_DISPLAY_NUMBER", "917012609326")
    cur.setdefault("PUBLIC_SITE", "https://howcome.in")
    cur.setdefault("TEST_PRICE_RUPEES", "")
    cur.setdefault("SHOP_TEST_EMAILS", "paggyandrews@gmail.com")
    with open(path, "w", encoding="utf-8") as f:
        f.write("# HOW COME shop settings (not secret). Written by shop-setup.\n")
        for k in ("RAZORPAY_KEY_ID", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_DISPLAY_NUMBER",
                  "PUBLIC_SITE", "TEST_PRICE_RUPEES", "SHOP_TEST_EMAILS"):
            f.write(f"{k}={cur.get(k, '')}\n")
    print(f"\nSaved {path}")
    print(f"WhatsApp webhook VERIFY TOKEN (you'll paste this in Meta): {cur['WHATSAPP_VERIFY_TOKEN']}")


SECRETS = [
    ("RAZORPAY_KEY_SECRET", "Razorpay Key SECRET (from your Notepad, next to the Key ID)"),
    ("RAZORPAY_WEBHOOK_SECRET", "Razorpay WEBHOOK secret (any long password you make up; you'll type the same one in Razorpay)"),
    ("WHATSAPP_TOKEN", "WhatsApp PERMANENT token (from your Notepad, the long one starting with EAA)"),
    ("WHATSAPP_APP_SECRET", "Meta APP SECRET (developers.facebook.com > How Come messages > App settings > Basic > App secret > Show)"),
]


def setup():
    ensure_venv()
    print("\nStep 1: sign in to Firebase. A browser window opens - choose the Google account that owns How Come.")
    run(f"{FB} login")
    write_env()
    print("\nStep 2: secret keys. For each one, paste the value and press Enter (nothing shows while you paste - that's normal).")
    for name, label in SECRETS:
        print(f"\n=== {name} ===\n{label}")
        run(f"{FB} functions:secrets:set {name} --force")
    print("\nSetup finished. Next: run '2 DEPLOY SHOP.bat'.")


def deploy(only="functions"):
    ensure_venv()
    if not os.path.exists(os.path.join(FN, ".env")):
        sys.exit("Run '1 SETUP SHOP (once).bat' first.")
    # 2026-12-05: firebase-tools' HTTP discovery of the Python functions fails on this PC ("fetch failed"),
    # so write the functions manifest ourselves; firebase-tools uses functions.yaml when it exists.
    yml = os.path.join(FN, "functions.yaml")
    gen = ("import os,sys; os.chdir(sys.argv[1]); from firebase_functions.private import serving as s; "
           "open('functions.yaml','w',encoding='utf-8').write(s.functions_as_yaml(s.get_functions()))")
    if run(f'"{VENV_PY}" -c "{gen}" "{FN}"', cwd=FN) or not os.path.exists(yml):
        sys.exit("Could not read the shop functions - send Claude a screenshot of the red text above.")
    try:
        code = run(f"{FB} deploy --only {only} --force")
    finally:
        if os.path.exists(yml):
            os.remove(yml)
    if code:
        sys.exit("Deploy failed - send Claude a screenshot of the red text above.")
    base = "https://asia-south1-how-come-80e31.cloudfunctions.net"
    print("\nDeployed! Webhook addresses (needed once, see README):")
    print(f"  Razorpay webhook URL : {base}/razorpay_webhook")
    print(f"  WhatsApp callback URL: {base}/whatsapp_webhook")


def upload():
    key = os.path.join(APP, "scripts", "serviceAccountKey.json")
    if not os.path.exists(key):
        sys.exit("scripts\\serviceAccountKey.json is missing (Firebase console > Project settings > Service accounts > Generate new private key).")
    ensure_venv()
    code = r'''
import json, os, sys
import firebase_admin
from firebase_admin import credentials, storage
key, books, fn = sys.argv[1], sys.argv[2], sys.argv[3]
firebase_admin.initialize_app(credentials.Certificate(key), {"storageBucket": "how-come-80e31.firebasestorage.app"})
b = storage.bucket()
from google.cloud.storage.retry import DEFAULT_RETRY
RETRY = DEFAULT_RETRY.with_timeout(1800) if hasattr(DEFAULT_RETRY, "with_timeout") else DEFAULT_RETRY.with_deadline(1800)
failed = []
prods = json.load(open(os.path.join(fn, "products.json"), encoding="utf-8"))
for pid, p in prods.items():
    folder = os.path.join(os.path.dirname(books), p["folder"]) if p.get("folder") else books   # each product's own folder in COMBINED PDF
    print(f"\n== {p['name']} ({len(p['books'])} books, from {folder})")
    for i, bk in enumerate(p["books"], 1):
        if bk.get("master"):
            print(f"[{i}/{len(p['books'])}] shared with another product, no upload  {bk['file']}"); continue
        src = os.path.join(folder, bk["file"])
        if not os.path.exists(src):
            print(f"[{i}/{len(p['books'])}] MISSING on this PC: {bk['file']}"); continue
        blob = b.blob(f"masters/{pid}/{bk['file']}")
        if blob.exists():
            blob.reload()
            if blob.size == os.path.getsize(src):
                print(f"[{i}/{len(p['books'])}] already uploaded  {bk['file']}"); continue
        # Small chunks + long retry window, so a slow connection doesn't time out (2026-12-01).
        blob.chunk_size = 1024 * 1024
        print(f"[{i}/{len(p['books'])}] uploading {os.path.getsize(src)//2**20} MB  {bk['file']}", flush=True)
        try:
            blob.upload_from_filename(src, content_type="application/pdf", timeout=(60, 600), retry=RETRY)
        except Exception as e:
            failed.append(bk['file']); print(f"   could not upload this one ({type(e).__name__}) - it will be retried next run", flush=True)
if failed:
    print(f"\n{len(failed)} book(s) did not upload (slow connection). Run '3 UPLOAD BOOKS.bat' again - finished ones are skipped.")
else:
    print("All books are in Firebase Storage (private folder 'masters').")
'''
    tmp = os.path.join(FN, "_upload_books.py")
    open(tmp, "w", encoding="utf-8").write(code)
    try:
        run(f'"{VENV_PY}" "{tmp}" "{key}" "{BOOKS}" "{FN}"', cwd=FN)
    finally:
        os.remove(tmp)


def test_price(v):
    path = os.path.join(FN, ".env")
    s = open(path, encoding="utf-8").read()
    s = re.sub(r"(?m)^TEST_PRICE_RUPEES=.*$", f"TEST_PRICE_RUPEES={v}", s)
    open(path, "w", encoding="utf-8").write(s)
    print("Test price set to", f"Rs {v}" if v else "OFF (real prices)")
    deploy()


def razorpay_keys():
    """Re-enter the Razorpay Key ID + Key Secret as a matching pair, then redeploy (2026-12-01)."""
    path = os.path.join(FN, ".env")
    s = open(path, encoding="utf-8").read()
    cur = re.search(r"(?m)^RAZORPAY_KEY_ID=(.*)$", s).group(1)
    print("Razorpay dashboard > Account & Settings > Websites & API keys shows your Key ID.")
    print(f"Key ID saved now: {cur}")
    while True:
        v = input("Paste the Key ID shown in Razorpay (or press Enter to keep the one above): ").strip() or cur
        if re.fullmatch(r"rzp_(test|live)_[A-Za-z0-9]+", v):
            break
        print("   That doesn't look right, please check and type it again.")
    s = re.sub(r"(?m)^RAZORPAY_KEY_ID=.*$", f"RAZORPAY_KEY_ID={v}", s)
    open(path, "w", encoding="utf-8").write(s)
    print("\nNow the Key SECRET that belongs to this same Key ID (from Notepad).")
    print("If you're not sure, click 'Regenerate Key' in Razorpay, run this file again and use the NEW Key ID and Secret.")
    print("Paste it and press Enter (nothing shows while you paste).")
    run(f"{FB} functions:secrets:set RAZORPAY_KEY_SECRET --force")
    deploy()


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        {"setup": setup, "deploy": deploy, "upload": upload,
         "rzpkeys": razorpay_keys, "test1": lambda: test_price("1"), "real": lambda: test_price("")}[what]()
    finally:
        pause()
