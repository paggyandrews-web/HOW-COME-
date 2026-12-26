"""One command to bring every topic-wise PDF book question into the app.

Reads the same data the PDF books are built from (COMBINED PDF/_tools/topic_tags) and adds the
questions that are NOT already in the app (Full 100, English section, Malayalam section):
    only as typed text, where a hand-checked retyped version exists (<slug>_text.py of the English-medium books,
    ml_text.json here for Malayalam questions typed for the app only: {id: {q, A, B, C, D}}).
Questions that exist only as a cutting of the question paper are left out (owner's rule, 2026-12-24).
The answer is always the Final Key letter stored in <slug>_blocks.json. Cancelled questions are left out.

writes  src/data/pyqExtra/<slug>.json   questions of each subject (one that sits in two books is in both files)
        src/data/pyqExtraPapers.json    code / date / post of papers that are only in the books
then runs build.py (src/data/pyqTopics.json + pyqSubjects.json).

usage: python sync.py
"""
import json, os, re, shutil, sys
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(HERE, '..', '..'))
BASE = 'C:/CORNER STONE/COMBINED PDF/'
TAGS = BASE + '_tools/topic_tags/'
OUTQ = os.path.join(APP, 'src', 'data', 'pyqExtra')
OUTP = os.path.join(APP, 'src', 'data', 'pyqExtraPapers.json')
RN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii']
SUP = dict(zip('0123456789+-–−=()n', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁻⁼⁽⁾ⁿ'))
SUB = dict(zip('0123456789+-–−=()', '₀₁₂₃₄₅₆₇₈₉₊₋₋₋₌₍₎'))


def load(p):
    return json.load(open(p, encoding='utf-8'))


def norm(k):
    m = re.match(r'0*(\d+)-(\d{4})-(.*)$', k)
    return f'{int(m[1])}-{m[2]}-{m[3]}' if m else k


# ---------- typed text -> the app's plain-text shape ----------
def plain(s):
    def sup(m):
        t = m[1]
        if t in ('th', 'st', 'nd', 'rd'):
            return t
        return ''.join(SUP[c] for c in t) if all(c in SUP for c in t) else f'^({t})'

    def sub(m):
        t = m[1]
        return ''.join(SUB[c] for c in t) if all(c in SUB for c in t) else t
    s = re.sub(r'(\d)?\^\{(\d+)\}⁄~\{(\d+)\}', lambda m: (m[1] + ' ' if m[1] else '') + m[2] + '/' + m[3], s)   # 2^{1}⁄~{2} -> 2 1/2
    s = re.sub(r'\^\{(.+?)\}', sup, s)
    s = re.sub(r'~\{(.+?)\}', sub, s)
    s = re.sub(r'\*\*(.+?)\*\*', r'\1', s)
    s = re.sub(r'\*(.+?)\*', r'\1', s)
    return s.strip()


def label(style, i):
    core = re.sub(r'[^A-Za-z]', '', style)
    t = {'x': RN[i] if i < 7 else '', 'X': RN[i].upper() if i < 7 else '', 'n': str(i + 1),
         'a': 'abcdefgh'[i], 'A': 'ABCDEFGH'[i]}[core]
    return style.replace(core, t)


def question_text(parts):
    out = []
    for p in parts:
        if isinstance(p, str):
            out.append(plain(p))
        elif p[0] == 'match':
            for a, b, c, d in p[1]:
                left = f'{a} {plain(b)}'.strip()
                out.append((left or '| ') + ' | ' + f'{c} {plain(d)}'.strip())   # empty left cell: the app drops a bare leading one
        else:
            out += [f'{label(p[0], i)} {plain(t)}' for i, t in enumerate(p[1])]
    return '\n'.join(out)


def is_text(entry):
    parts, opts = entry
    return bool(opts) and len(opts) == 4 and all(str(o).strip() for o in opts) \
        and all(isinstance(p, str) or p[0] != 'img' for p in parts)


def main():
    sys.path.insert(0, HERE)
    import build
    subj = build.load_subj()
    data = os.path.join(APP, 'src', 'data')
    full = {norm(q['id']) for q in load(os.path.join(data, 'fullQuestions.json'))}   # deleted ones too: they stay out
    # explained sections: same paper (code, year, medium) and question number
    explained = set()
    for f in ('questions.json', 'mlQuestions.json'):
        for q in load(os.path.join(data, f)):
            explained.add(norm(f"{re.sub('-OL-M$', '-OL', q['paperId'])}-Q{q['questionNumber']}"))
    posts = {}
    for p in load(BASE + 'combined_index.json'):
        posts[p['paperCode']] = p.get('post') or ''
    olp = TAGS + 'ol_posts.json'
    if os.path.exists(olp):
        posts.update(load(olp))

    slugs = [s for s, _ in build.SUBJECTS]
    # typed editions first, so a question is found in whichever book has its typed text
    typed, blocks = {}, {}
    for s in slugs:
        for f in (s, s + '-english'):
            bp = TAGS + f + '_blocks.json'
            if not os.path.exists(bp):
                continue
            blocks[f] = load(bp)
            tp = TAGS + f + '_text.py'
            if f.endswith('-english') and os.path.exists(tp):
                ns = {}
                exec(open(tp, encoding='utf-8').read(), ns)
                typed.update({k: (f, v) for k, v in ns['Q'].items()})

    ml = load(os.path.join(HERE, 'ml_text.json'))

    out = {s: [] for s in slugs}
    papers, seen, letters = {}, {}, {}
    n = dict(text=0, picture=0, cancelled=0, in_app=0)
    for s in slugs:
        for f in (s + '-english', s):
            rows = blocks.get(f, [])
            for x in rows:
                if x.get('passage'):
                    continue
                qid = f"{x['pid']}-Q{x['q']}"
                k = norm(qid)
                if x.get('let') in 'ABCD' and x.get('let'):
                    if letters.setdefault(k, x['let']) != x['let']:
                        sys.exit(f'STOP: {qid} has two different answers in the book data')
                if k in seen:                       # already read for another book: list it under this subject too
                    if seen[k] and all(o is not seen[k] for o in out[s]):
                        out[s].append(seen[k])
                    continue
                seen[k] = None
                if k in full or k in explained:
                    n['in_app'] += 1
                    continue
                if x.get('let') not in ('A', 'B', 'C', 'D'):
                    n['cancelled'] += 1
                    continue
                q = {'id': qid, 'paperId': x['pid'], 'questionNumber': x['q'], 'questionText': '',
                     'optionA': '', 'optionB': '', 'optionC': '', 'optionD': '', 'correctAnswer': x['let'], 'status': 'active'}
                entry = typed.get(qid)
                if entry and is_text(entry[1]):
                    parts, opts = entry[1]
                    q['questionText'] = question_text(parts)
                    for l, o in zip('ABCD', opts):
                        q['option' + l] = plain(str(o))
                    q['medium'] = 'E'
                    n['text'] += 1
                elif qid in ml:
                    q['questionText'] = ml[qid]['q']
                    for l in 'ABCD':
                        q['option' + l] = ml[qid][l]
                    q['medium'] = ml[qid].get('medium', 'M')
                    n['text'] += 1
                else:                               # only a cutting of the paper exists: not for the app (owner, 2026-12-24)
                    n['picture'] += 1
                    continue
                out[s].append(q)
                seen[k] = q
                papers.setdefault(x['pid'], {'id': x['pid'], 'paperCode': x['code'].split(' (')[0],
                                             'date': x['date'], 'post': posts.get(x['code'], '')})

    if os.path.isdir(OUTQ) or os.path.exists(OUTP):  # timestamped backup of the data about to be replaced
        bk = os.path.join(APP, 'tools', 'pyq_topics', '_backup', datetime.now().strftime('%Y%m%d-%H%M%S'))
        os.makedirs(bk)
        if os.path.isdir(OUTQ):
            shutil.copytree(OUTQ, os.path.join(bk, 'pyqExtra'))
        for f in ('pyqExtraPapers.json', 'pyqTopics.json', 'pyqSubjects.json'):
            if os.path.exists(os.path.join(data, f)):
                shutil.copy2(os.path.join(data, f), bk)
    os.makedirs(OUTQ, exist_ok=True)
    for s in slugs:
        json.dump(out[s], open(os.path.join(OUTQ, s + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    used = {q['paperId'] for s in slugs for q in out[s]}
    json.dump([papers[p] for p in papers if p in used], open(OUTP, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('already in app', n['in_app'], '| added as text', n['text'], '| left out, no typed text', n['picture'],
          '| cancelled by PSC, left out', n['cancelled'])
    build.main()


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
