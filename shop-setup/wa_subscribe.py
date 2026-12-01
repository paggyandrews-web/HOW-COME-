"""Make sure Meta sends WhatsApp messages for the How Come number to the shop (2026-12-01).
Finds the WhatsApp Business Account that owns the number and subscribes the app to it (subscribed_apps)."""
import getpass, sys, requests
G = "https://graph.facebook.com/v21.0"
PHONE_ID = "1419794324556951"
BUSINESS_ID = "995866120237758"
tok = getpass.getpass("Paste the WhatsApp PERMANENT token (EAA...) and press Enter (nothing shows): ").strip()
H = {"Authorization": "Bearer " + tok}
def get(p, **q):
    r = requests.get(G + p, headers=H, params=q, timeout=30); return r.status_code, r.json()
code, me = get(f"/{PHONE_ID}", fields="display_phone_number,verified_name,code_verification_status,name_status,platform_type,status")
print("Number:", me)
wabas = []
for edge in ("owned_whatsapp_business_accounts", "client_whatsapp_business_accounts"):
    c, j = get(f"/{BUSINESS_ID}/{edge}", fields="id,name")
    if c == 200: wabas += j.get("data", [])
    else: print(edge, j.get("error", {}).get("message"))
# The token's own scopes list the WhatsApp accounts it may manage (no business_management needed).
c, j = requests.get(G + "/debug_token", params={"input_token": tok, "access_token": tok}, timeout=30).status_code, None
dj = requests.get(G + "/debug_token", params={"input_token": tok, "access_token": tok}, timeout=30).json()
cands = []
for s in dj.get("data", {}).get("granular_scopes", []):
    if s.get("scope", "").startswith("whatsapp_business"):
        cands += s.get("target_ids", [])
cands += ["3339187232931723"]   # asset id seen in WhatsApp Manager
for cid in dict.fromkeys(cands):
    if cid not in [w["id"] for w in wabas]: wabas.append({"id": cid, "name": "?"})
target = None
for w in wabas:
    c, j = get(f"/{w['id']}/phone_numbers", fields="id,display_phone_number")
    ids = [p["id"] for p in j.get("data", [])]
    print(f"WABA {w['id']} {w.get('name')}: numbers {[p.get('display_phone_number') for p in j.get('data', [])]}")
    if PHONE_ID in ids: target = w["id"]
if not target:
    sys.exit("Could not find the WhatsApp account for the number. Send Claude a screenshot.")
c, j = get(f"/{target}/subscribed_apps"); print("Subscribed apps before:", j)
r = requests.post(G + f"/{target}/subscribed_apps", headers=H, timeout=30); print("Subscribe:", r.status_code, r.json())
c, j = get(f"/{target}/subscribed_apps"); print("Subscribed apps now:", j)
print("\nDone. Now send the order message again from your own WhatsApp.")
