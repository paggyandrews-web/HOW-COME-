"""Telegram alert for every "Report this question" in the app (2026-12-15).

Run through '14 TELEGRAM REPORT ALERTS.bat'. It:
  1. asks for a Telegram bot token (make a bot with @BotFather) and checks it,
  2. finds your own chat id after you send the bot a message,
  3. saves the chat id in functions/.env and the token as a Firebase secret,
  4. sends a test message, then deploys the functions.
"""
import os, re, sys, tempfile

import requests

import shop_setup as s

ENV = os.path.join(s.FN, ".env")


def tg(token, method, **kw):
    r = requests.post(f"https://api.telegram.org/bot{token}/{method}", json=kw, timeout=30)
    try:
        return r.json()
    except ValueError:
        return {"ok": False, "description": r.text[:200]}


def set_env(key, value):
    lines = open(ENV, encoding="utf-8").read().splitlines() if os.path.exists(ENV) else []
    lines = [l for l in lines if not l.startswith(key + "=")]
    lines.append(f"{key}={value}")
    open(ENV, "w", encoding="utf-8").write("\n".join(lines) + "\n")


def main():
    print("=== Telegram alerts for reported questions ===\n")
    print("You need a Telegram bot. If you don't have one for this yet:")
    print("  open Telegram -> search @BotFather -> send /newbot -> pick a name -> copy the token it gives you.")
    print("(Use a NEW bot, not the quiz bot, so the two don't get in each other's way.)\n")
    while True:
        token = input("Paste the bot token and press Enter: ").strip()
        if not re.fullmatch(r"\d+:[A-Za-z0-9_-]{30,}", token):
            print("   That doesn't look like a bot token (it looks like 123456789:ABC...). Try again.")
            continue
        me = tg(token, "getMe")
        if me.get("ok"):
            break
        print("   Telegram did not accept that token:", me.get("description"))
    bot = me["result"].get("username", "")
    print(f"\nToken OK - bot @{bot}.")

    print(f"\nNow open Telegram, search @{bot}, press START (or send it any message).")
    chat = None
    while not chat:
        s.pause("When you have sent it, press Enter here...")
        upd = tg(token, "getUpdates", timeout=5)
        for u in reversed(upd.get("result") or []):
            m = u.get("message") or u.get("my_chat_member") or {}
            c = m.get("chat") or {}
            if c.get("type") == "private" and c.get("id"):
                chat = c["id"]
                who = c.get("first_name") or c.get("username") or ""
                break
        if not chat:
            print("   No message found yet. Send the bot a message (e.g. hi) and try again.")
    print(f"Found your chat ({who}).")

    test = tg(token, "sendMessage", chat_id=chat,
              text="✅ HOW COME: question-report alerts will arrive here.")
    if not test.get("ok"):
        sys.exit("Could not send a test message: " + str(test.get("description")))
    print("Test message sent - check Telegram.")

    set_env("TELEGRAM_ADMIN_CHAT_ID", str(chat))
    print("Saved the chat id in functions/.env.")

    print("\nSaving the bot token as a Firebase secret...")
    fd, path = tempfile.mkstemp(suffix=".txt")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(token)
        if s.run(f'{s.FB} functions:secrets:set TELEGRAM_BOT_TOKEN --force --data-file "{path}"'):
            sys.exit("Saving the secret failed - send Claude a screenshot of the red text above.")
    finally:
        os.remove(path)

    print("\nDeploying (a few minutes)...")
    s.deploy()
    print("\nDone. Every new question report will now come to you on Telegram.")


if __name__ == "__main__":
    try:
        main()
    finally:
        s.pause()
