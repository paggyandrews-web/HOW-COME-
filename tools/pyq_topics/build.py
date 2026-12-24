"""Build src/data/pyqTopics.json: Full 100 questions grouped Subject -> Topic (chapter) -> Subtopic.

Source of truth for the grouping is the COMBINED PDF topic-wise books:
  - chapter names: SUBJ table in COMBINED PDF/_tools/build_topic.py
  - tags + subtopic names: COMBINED PDF/_tools/topic_tags/<slug>.json and <slug>-english.json
Only questions that exist in src/data/fullQuestions.json or src/data/pyqExtra/ (the book questions
that no Full 100 paper has, written by sync.py) are listed. AI-translated
renderings (paper ids ending -M-EN) and PSC-deleted questions are left out.

usage: python sync.py   after the books change (it runs this file at the end)
       python build.py  (writes the file and prints a summary)
"""
import json, os, re, sys
from datetime import datetime
from subj import load_subj

APP = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TAGS = 'C:/CORNER STONE/COMBINED PDF/_tools/topic_tags'
OUT = os.path.join(APP, 'src', 'data', 'pyqTopics.json')

# (slug, group) in the order the Subjects screen shows them. English and Malayalam also have
# their own sections with explanations; here they carry the topic-wise book's questions.
SUBJECTS = [
    ('kerala-history', 'History'), ('indian-history', 'History'), ('world-history', 'History'),
    ('kerala-geography', 'Geography'), ('india-geography', 'Geography'), ('world-geography', 'Geography'),
    ('indian-constitution', 'Polity, Governance and Economy'), ('kerala-administration', 'Polity, Governance and Economy'),
    ('civics', 'Polity, Governance and Economy'), ('important-laws', 'Polity, Governance and Economy'),
    ('economics', 'Polity, Governance and Economy'),
    ('physics', 'Science'), ('chemistry', 'Science'), ('biology-public-health', 'Science'),
    ('science-and-technology', 'Science'),
    ('arts-sports-literature-culture', 'More subjects'), ('computer-science', 'More subjects'),
    ('current-affairs', 'More subjects'), ('simple-arithmetic-mental-ability', 'More subjects'),
    ('general-english', 'Languages'), ('regional-language', 'Languages'),
    ('si-special', 'Post-wise special topics'), ('special-topics-typewriting', 'Post-wise special topics'),
]
EXTRA = os.path.join(APP, 'src', 'data', 'pyqExtra')


def norm(k):
    m = re.match(r'0*(\d+)-(\d{4})-(.*)$', k)
    return f'{int(m[1])}-{m[2]}-{m[3]}' if m else k


def natkey(s):
    return [int(t) if t.isdigit() else t for t in re.split(r'(\d+)', s)]


def main():
    subj = load_subj()
    qs = json.load(open(os.path.join(APP, 'src/data/fullQuestions.json'), encoding='utf-8'))
    papers = json.load(open(os.path.join(APP, 'src/data/fullPapers.json'), encoding='utf-8'))
    for f in sorted(os.listdir(EXTRA)) if os.path.isdir(EXTRA) else []:
        qs += json.load(open(os.path.join(EXTRA, f), encoding='utf-8'))
    ep = os.path.join(APP, 'src', 'data', 'pyqExtraPapers.json')
    if os.path.exists(ep):
        have = {p['id'] for p in papers}
        papers += [p for p in json.load(open(ep, encoding='utf-8')) if p['id'] not in have]
    pdate = {}
    for p in papers:
        try:
            pdate[p['id']] = datetime.strptime(p['date'], '%d-%b-%Y').timestamp()
        except Exception:
            pdate[p['id']] = 0
    qmap = {q['id']: q for q in qs if q.get('status') != 'deleted' and not q['paperId'].endswith('-M-EN')}
    # tag keys and app ids differ in zero-padding ("085-2026-M" vs "85-2026-M"), so match on the normalised form
    byn = {norm(i): i for i in qmap}

    def order(ids):
        return sorted(set(ids), key=lambda i: (-pdate.get(qmap[i]['paperId'], 0), qmap[i]['paperId'], qmap[i]['questionNumber']))

    out, unique_all = [], set()
    for slug, group in SUBJECTS:
        cfg = subj[slug]
        prefix = cfg['prefix']
        tags, subnames = {}, {}
        for f in (slug, slug + '-english'):
            path = os.path.join(TAGS, f + '.json')
            if not os.path.exists(path):
                continue
            d = json.load(open(path, encoding='utf-8'))
            subnames.update(d.get('subtopics') or {})
            tags.update(d['tags'])

        placed = {}  # chapter id -> {sub id or '' -> [question ids]}
        for key, t in tags.items():
            qid = byn.get(norm(key))
            if not qid:
                continue
            for ch in (t.get('primary'), t.get('secondary')):
                if not ch or not ch.startswith(prefix + '-'):
                    continue
                sub = (t.get('sub') or {}).get(ch) or ''
                if sub and sub not in subnames:
                    sub = ''
                placed.setdefault(ch, {}).setdefault(sub, []).append(qid)

        chapters, uniq = [], set()
        for cid, cname, cdesc in cfg['chapters']:
            full = f'{prefix}-{cid}'
            groups = placed.get(full)
            if not groups:
                continue
            subs = [{'id': s, 'name': subnames[s], 'q': order(groups[s])}
                    for s in sorted((s for s in groups if s), key=natkey)]
            rest = order(groups.get('', []))
            allq = order([i for v in groups.values() for i in v])
            uniq.update(allq)
            ch = {'id': full, 'name': cname, 'desc': cdesc, 'n': len(allq), 'subs': subs}
            if rest:
                ch['rest'] = rest
            if not subs:
                ch['q'] = allq
            chapters.append(ch)
        unique_all |= uniq
        name = cfg['name']
        out.append({'slug': slug, 'name': name, 'group': group, 'n': len(uniq), 'chapters': chapters})
        print(f'{name:40} {len(uniq):5} questions  {len(chapters):2} topics  {sum(len(c["subs"]) for c in chapters):3} subtopics')

    json.dump({'subjects': out}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    # small summary for the Subjects screen, so it doesn't load every question id
    summary = [{'slug': s['slug'], 'name': s['name'], 'group': s['group'], 'n': s['n'], 'topics': len(s['chapters']),
                'subtopics': sum(len(c['subs']) for c in s['chapters'])} for s in out]
    json.dump(summary, open(OUT.replace('pyqTopics.json', 'pyqSubjects.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'TOTAL unique questions: {len(unique_all)} of {len(qmap)} questions in the app ->', OUT,
          f'({os.path.getsize(OUT)//1024} KB)')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
