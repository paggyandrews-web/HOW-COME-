"""Daily mock test as quiz polls in the Telegram channel (2026-12-30).

Run through '15 DAILY MOCK POLLS.bat'. It uses the quiz bot token already saved in telegram_polls/config.txt:
  1. checks the bot can post in the channel, and that comments are on,
  2. checks howcome.in has the ready-made poll files,
  3. saves the token as a Firebase secret and deploys only daily_mock_polls, daily_mock_revision and daily_english_paper.
`python telegram_daily_polls.py --check` does 1 and 2 only and changes nothing.
"""
import datetime, os, re, sys, tempfile

import requests

import shop_setup as s

CHANNEL = "@howcomepsc"
CONFIG = os.path.join(s.APP, "telegram_polls", "config.txt")


def tg(token, method, **kw):
    try:
        return requests.post(f"https://api.telegram.org/bot{token}/{method}", json=kw, timeout=30).json()
    except (requests.RequestException, ValueError):
        return {"ok": False, "description": "could not reach Telegram"}   # never print the error: it holds the token


def main():
    m = re.search(r"^\s*BOT_TOKEN\s*=\s*(\d+:\S+)", open(CONFIG, encoding="utf-8").read(), re.M)
    if not m:
        sys.exit("No BOT_TOKEN in telegram_polls/config.txt.")
    token = m[1]
    me = tg(token, "getMe")
    if not me.get("ok"):
        sys.exit("Telegram did not accept the bot token: " + str(me.get("description")))
    bot = me["result"]
    mem = tg(token, "getChatMember", chat_id=CHANNEL, user_id=bot["id"])
    if not (mem.get("result") or {}).get("can_post_messages"):
        sys.exit(f"@{bot['username']} cannot post in {CHANNEL}. In the channel: Administrators -> Add Admin -> "
                 f"@{bot['username']} -> turn on Post Messages. Then run this again.")
    print(f"OK  @{bot['username']} can post in {CHANNEL}")
    chat = tg(token, "getChat", chat_id=CHANNEL).get("result") or {}
    if chat.get("linked_chat_id"):
        print("OK  Comments are on")
    else:
        print("!!  Comments are OFF, so nobody can comment their marks.\n"
              "    Turn on: channel -> Edit -> Discussion -> pick or create a group.")

    ist = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
    url = f"https://howcome.in/telegram-polls/HC-DAILY-{datetime.datetime.now(ist).date()}.json"
    r = requests.get(url, timeout=20)
    if not r.ok or "json" not in r.headers.get("content-type", ""):
        sys.exit("!!  howcome.in does not have today's poll file yet. Push the app, wait for it to go live, then run this again.")
    print(f"OK  Today's polls are ready: Mock #{r.json()['mockNumber']}")
    r = requests.get("https://howcome.in/telegram-polls/PAPERS.json", timeout=20)
    if not r.ok or "json" not in r.headers.get("content-type", ""):
        sys.exit("!!  howcome.in does not have the English papers yet. Push the app, wait for it to go live, then run this again.")
    print(f"OK  English papers are ready: {len(r.json())}, starting with {r.json()[0]}")
    if "--check" in sys.argv:
        return

    print("\nSaving the bot token as a Firebase secret...")
    fd, path = tempfile.mkstemp(suffix=".txt")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(token)
        if s.run(f'{s.FB} functions:secrets:set TELEGRAM_QUIZ_BOT_TOKEN --force --data-file "{path}"'):
            sys.exit("Saving the secret failed - send Claude a screenshot of the red text above.")
    finally:
        os.remove(path)
    print("\nDeploying (a few minutes)...")
    s.deploy("functions:daily_mock_polls,functions:daily_mock_revision,functions:daily_english_paper")
    print("\nDone. The mock test will post to the channel every day at 7:05 PM, the revision at 10:30 AM,\n"
          "and one PSC English paper at 2:00 PM.")


if __name__ == "__main__":
    main()
