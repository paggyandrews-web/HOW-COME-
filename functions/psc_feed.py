"""Reads the public list pages of keralapsc.gov.in and turns new entries into Telegram messages.

No Firebase or Telegram code here, so it can be tried from any computer: `python psc_feed.py` prints what is on
the PSC pages now, as the messages that would be posted. main.py (psc_updates) does the posting.
"""
import datetime, hashlib, html, re, sys
from urllib.parse import quote, urljoin

import requests

BASE = "https://www.keralapsc.gov.in/"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
# "latest" is last: the same ranked/short lists are on their own pages with more details.
SOURCES = ("notifications", "answerkey_omrexams", "answerkey_onlineexams", "rankedlist", "shortlists", "latest")
OLD_DAYS = 5          # an entry uploaded longer ago than this is recorded, not posted (site clean-ups, moved files)
ICONS = {"New Notification": "📢", "Final Answer Key": "✅", "Provisional Answer Key": "📝", "Ranked List": "🏆",
         "Short List": "📋", "Probability List": "📋", "Addendum/Erratum": "✏️"}
FOOTER = '\n\n📲 <b>HOW COME?</b> - Kerala PSC\n<a href="https://t.me/howcomepsc">t.me/howcomepsc</a>'   # under every post
MEDIUMS = {"M": "Malayalam", "T": "Tamil", "K": "Kannada"}


def fetch(path):
    r = requests.get(urljoin(BASE, path), timeout=40, headers={"User-Agent": UA, "Accept-Language": "en"})
    r.raise_for_status()
    return r.text


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def links(s):
    """[(full address, text)] of the links in a piece of HTML.

    The site sometimes serves the same page with /index.php/ in every link (2027-01-01: 20 old keys looked new),
    so every address is brought to one form."""
    return [(re.sub(r"^https?://(?:www\.)?keralapsc\.gov\.in/+(?:index\.php/+)?", BASE, quote(urljoin(BASE, html.unescape(u).strip()), safe=":/?&=%#+,;@()~!*'")), clean(t))
            for u, t in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', s, re.S)]


def mark(*parts):
    return hashlib.sha1("|".join(parts).encode()).hexdigest()[:16]


def rows(page):
    """Each table row as {column: html}. Columns are named by their views-field-... class."""
    out = []
    for tr in re.findall(r"<tr.*?</tr>", page, re.S):
        cells = {}
        for cls, body in re.findall(r'<td[^>]*class="views-field views-field-([\w-]+)"[^>]*>(.*?)</td>', tr, re.S):
            cells.setdefault(cls, body)
        if cells:
            out.append((cells, tr))
    return out


def upload_date(cells):
    m = re.search(r"(\d{2})-(\d{2})-(\d{4})", cells.get("created", ""))
    return datetime.date(int(m[3]), int(m[2]), int(m[1])) if m else None


def gazette_date(title):
    m = re.search(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})", title)
    try:
        return datetime.date(int(m[3]), int(m[2]), int(m[1])) if m else None
    except ValueError:
        return None


def field(body, name):
    """A line such as 'Question Paper Code: 110/26' from an answer key's details (one or many on a line)."""
    m = re.search(name + r"\s*:\s*(.*?)\s*(?=,?\s*(?:Question Paper|Category Code|Name Of Post|Exam\s*:|Department"
                         r"|Date Of Test)|$)", body, re.I)
    return m[1].strip(" ,:") if m else ""


def parse(source, page):
    """Entries of one page, newest first. ids: any one already seen means the entry is not new."""
    items = []
    for cells, tr in rows(page):
        if source == "notifications":
            found = links(tr)
            last = re.search(r'<time datetime="(\d{4})-(\d{2})-(\d{2})', tr)
            if found and last:
                items.append({"kind": "New Notification", "title": found[0][1], "cat": found[-1][1], "url": found[0][0],
                              "last": f"{last[3]}-{last[2]}-{last[1]}", "date": gazette_date(found[0][1]), "ids": [mark(found[0][0])],
                              "closes": datetime.date(int(last[1]), int(last[2]), int(last[3]))})
            continue

        title, body = clean(cells.get("title", "")), clean(cells.get("body", ""))
        files = [u for u, _ in links(cells.get("field-file", ""))]
        if not title or not files:
            continue
        item = {"title": title, "date": upload_date(cells), "ids": [mark(u) for u in files]}
        if source.startswith("answerkey"):
            kind = clean(cells.get("term-node-tid", ""))
            if "answer key" not in kind.lower():
                continue
            page_url = (links(cells["title"]) or [(files[0], "")])[0][0]
            # The kind is part of the id, so a provisional key that becomes final is posted again.
            item.update(kind=kind, ids=[mark(page_url, kind)], was=mark(page_url, "Provisional Answer Key"), code=field(body, "Question Paper Code"),
                        test=re.sub(r"\s", "", field(body, "Date Of Test")), cat=field(body, r"Category\s*Code"),
                        medium=field(body, "Question Paper Medium"), files=files,
                        questions=[u for u, _ in links(cells.get("field-omr-question-paper", ""))])
        else:
            kind = {"rankedlist": "Ranked List", "shortlists": "Short List"}.get(source) or clean(cells.get("type", ""))
            kind = {"Short Lists": "Short List", "Latest": "PSC Update"}.get(kind, kind) or "PSC Update"
            if kind == "Short List" and re.search(r"\bP\.?L\.?\s*NO|probability", f"{title} {body}", re.I):
                kind = "Probability List"
            cat = re.search(r"cat[a-z]*[\s.]*(?:no|number)?[\s.:]*(\d{1,3}/\d{4})", body, re.I)
            item.update(kind=kind, url=files[0], files=files, note=body if source == "latest" else "",
                        cat=cat[1] if cat and cat[1] not in title else "")
        items.append(item)
    return items


def collect(seen, known, get=fetch, today=None):
    """Read every page. Returns (new entries oldest first, marks to record without posting, pages read, problems).

    seen: marks already posted or recorded. known: pages read before - a page's first reading is only recorded,
    so the channel is never filled with old entries.
    """
    today = today or datetime.date.today()
    seen, new, quiet, done, problems = set(seen), [], [], [], []
    for source in SOURCES:
        try:
            items = parse(source, get(source))
            if not items:
                raise ValueError("no entries found - blocked, or the page layout changed")
        except Exception as e:
            problems.append(f"{source}: {e}")
            continue
        done.append(source)
        fresh = [i for i in items if not seen.intersection(i["ids"])]
        for i in reversed(fresh):
            # A provisional key turned final keeps its old upload date, but it is news.
            turned_final = i["kind"] == "Final Answer Key" and i["was"] in seen
            old = (i["date"] and (today - i["date"]).days > OLD_DAYS and not turned_final) or (i.get("closes") and i["closes"] < today)
            if source not in known or old:
                quiet += i["ids"]
            elif not seen.intersection(i["ids"]):   # not the same file twice in one reading
                new.append(i)
            seen.update(i["ids"])
    return group_keys(new), quiet, done, problems


def group_keys(items):
    """The Malayalam, Tamil and Kannada keys of one exam come as separate rows: make them one entry."""
    out, by = [], {}
    for i in items:
        k = (i["kind"], i["title"].lower(), i.get("test")) if "code" in i else None
        if k and k in by:
            by[k]["parts"].append(i)
            by[k]["ids"] = by[k]["ids"] + i["ids"]
        else:
            i = {**i, "parts": [i]}
            out.append(i)
            if k:
                by[k] = i
    return out


def esc(s):
    return html.escape(str(s), quote=True)


def a(url, text):
    return f'<a href="{esc(url)}">{esc(text)}</a>'


def file_links(files, code, word):
    """One link per file, named by its medium only when the paper code or the file name says so."""
    out = []
    for n, u in enumerate(files, 1):
        name = requests.utils.unquote(u).rsplit("/", 1)[-1]
        m = (re.search(r"[\s/-]([MTK])$", code) if len(files) == 1 else None) \
            or re.search(r"(?<![A-Za-z])([MTK])(?![A-Za-z])", name)
        label = f"{word} - {MEDIUMS[m[1]]}" if m else word if len(files) == 1 else f"{word} {n}"
        out.append("📄 " + a(u, label))
    return out


def gazette_posts(page):
    """Posts whose notification PDF is up. PSC adds the rest to the same page over the next days."""
    return [(u, t) for u, t in links(page) if u.lower().endswith(".pdf") and re.search(r"cat[a-z]*\.?\s*no", t, re.I)]


def message(item, get=fetch):
    return body_text(item, get) + FOOTER


def body_text(item, get):
    kind = item["kind"]
    out = [f"{ICONS.get(kind, '🔔')} <b>{esc(kind.upper())}</b>", "", f"<b>{esc(item['title'][:600])}</b>"]
    if kind == "New Notification":
        out += [f"Category No: {esc(re.sub(r'(?i)cat[.\s]*no[.\s:]*', '', item['cat']))}",
                f"Last date to apply: <b>{esc(item['last'])}</b>", ""]
        posts = gazette_posts(get(item["url"]))
        size, shown = 0, 0
        for u, t in posts:
            size += len(u) + len(t) + 25
            if size > 3000:   # Telegram allows 4096 in one message
                break
            out.append("• " + a(u, t))
            shown += 1
        if posts:
            out.append("")
        out.append("👉 " + a(item["url"], "All posts on the PSC website"))
        return "\n".join(out)

    if "code" in item:
        codes = ", ".join(dict.fromkeys(p["code"] for p in item["parts"] if p["code"]))
        out += [f"{name}: {esc(v[:300])}" for name, v in
                (("Question paper code", codes), ("Category No", item["cat"]), ("Exam date", item["test"])) if v]
        out.append("")
        for p in item["parts"]:
            out += file_links(p["files"], p["code"], "Answer key")
        for p in item["parts"]:
            out += file_links(p["questions"], p["code"], "Question paper")
        return "\n".join(out)

    if item["cat"]:
        out.append(f"Category No: {esc(item['cat'])}")
    squash = lambda s: re.sub(r"\W", "", s).lower()
    if item["note"] and squash(item["note"]) != squash(item["title"]):
        out.append(esc(item["note"][:500]))
    out += [""] + file_links(item["files"], "", "Download PDF")
    return "\n".join(out)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    found, _, read, bad = collect([], SOURCES)
    print(f"Pages read: {', '.join(read)}\nProblems: {bad or 'none'}\nOpen notifications, and uploads of the last {OLD_DAYS} days: {len(found)}")
    for entry in found:
        print("\n" + "-" * 60 + "\n" + message(entry))
