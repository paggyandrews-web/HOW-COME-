"""One command to bring every topic-wise PDF book question into the app.

Reads the same data the PDF books are built from (COMBINED PDF/_tools/topic_tags) and adds the
questions that are NOT already in the app (Full 100, English section, Malayalam section):
  - typed text  : where a hand-checked retyped version exists (<slug>_text.py of the English-medium books)
  - picture     : otherwise, the original PSC question clip as the book prints it, its words set on
                  narrower lines for phones (reflow.py) unless it holds a table or drawing
The answer is always the Final Key letter stored in <slug>_blocks.json. Cancelled questions are left out.

writes  src/data/pyqExtra/<slug>.json   questions of each subject (one that sits in two books is in both files)
        src/data/pyqExtraPapers.json    code / date / post of papers that are only in the books
        public/pyq/<id>.webp            question pictures
then runs build.py (src/data/pyqTopics.json + pyqSubjects.json).

usage: python sync.py            (only new or changed pictures are drawn, so a re-run is quick)
"""
import hashlib, io, json, os, re, shutil, sys
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(HERE, '..', '..'))
BASE = 'C:/CORNER STONE/COMBINED PDF/'
TAGS = BASE + '_tools/topic_tags/'
OUTQ = os.path.join(APP, 'src', 'data', 'pyqExtra')
OUTP = os.path.join(APP, 'src', 'data', 'pyqExtraPapers.json')
PICS = os.path.join(APP, 'public', 'pyq')
CACHE = os.path.join(HERE, 'pictures.json')   # id -> fingerprint of the clip it was drawn from
PX = 1100                                     # picture width for a full-width (510 pt) clip
LOOK = 'r2'                                   # change this to redraw every picture (after editing reflow.py)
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
                out.append(f'{a} {plain(b)}'.strip() + ' | ' + f'{c} {plain(d)}'.strip())
        else:
            out += [f'{label(p[0], i)} {plain(t)}' for i, t in enumerate(p[1])]
    return '\n'.join(out)


def is_text(entry):
    parts, opts = entry
    return bool(opts) and len(opts) == 4 and all(str(o).strip() for o in opts) \
        and all(isinstance(p, str) or p[0] != 'img' for p in parts)


# ---------- pictures ----------
def source_pdf(pid):
    clean = BASE + f'_source_papers_clean/{pid}_full.pdf'
    return clean if os.path.exists(clean) else BASE + f'_source_papers/{pid}_full.pdf'


def columns_wrap(pg, clip):
    """True when options printed side by side run on to a second line, so line-by-line reading would mix them."""
    rows = []
    for w in sorted(pg.get_text('words', clip=clip), key=lambda w: w[3]):
        if rows and w[3] - rows[-1][0] < 5:
            rows[-1][1].append(w[4])
        else:
            rows.append([w[3], [w[4]]])
    n = [sum(bool(re.match(r'\(?[ABCD]\)', t)) for t in r[1]) for r in rows]
    for i, c in enumerate(n[:-1]):
        if c >= 2 and n[i + 1] == 0 and any(len(t) > 1 for t in rows[i + 1][1]):
            return True
    return False


def draw(job):
    """job = (pdf, [(id, page, clip)]) -> [(id, problem or '')]"""
    import numpy as np
    import pymupdf as fitz
    from PIL import Image
    from reflow import reflow
    pdf, items = job
    res = []
    doc = fitz.open(pdf)
    cleaned = set()
    for qid, pi, clip in items:
        pg = doc[pi]
        if pi not in cleaned:                       # the PDF books' own page watermark (same test as reflow.wm_xrefs)
            cleaned.add(pi)
            for info in pg.get_image_info(xrefs=True):
                b = fitz.Rect(info['bbox'])
                if abs(b.width - 260) < 3 and abs(b.height - 260) < 3 and abs(b.x0 + b.x1 - pg.rect.width) < 4:
                    try:
                        pg.delete_image(info['xref'])
                    except Exception:
                        pass
        z = PX / 510
        pm = pg.get_pixmap(matrix=fitz.Matrix(z, z), clip=fitz.Rect(clip))
        a = np.frombuffer(pm.samples, dtype=np.uint8).reshape(pm.height, pm.width, pm.n)[:, :, :3].astype(int)
        problem = ''
        # the answer rail uses a yellow mark / red X: neither may ever show in a question picture
        yellow = (a[:, :, 0] > 200) & (a[:, :, 1] > 150) & (a[:, :, 2] < 120)
        red = (a[:, :, 0] > 180) & (a[:, :, 1] < 80) & (a[:, :, 2] < 80)
        if yellow.sum() > 40 or red.sum() > 40:
            problem = 'coloured mark'
        g = a.mean(2)
        ys, xs = np.where(g < 170)
        if len(ys) < 60:
            res.append((qid, 'blank'))
            continue
        y0, y1, x0, x1 = max(0, ys.min() - 8), ys.max() + 9, max(0, xs.min() - 8), xs.max() + 9
        g = np.clip(g, 0, 255).astype('uint8')
        small = None if columns_wrap(pg, fitz.Rect(clip)) else reflow(g[ys.min():ys.max() + 1, xs.min():xs.max() + 1], z)
        im = Image.fromarray(g[y0:y1, x0:x1] if small is None else np.pad(small, 6, constant_values=255))
        im = im.point(lambda v: 255 if v > 236 else v).quantize(8).convert('RGB')
        b = io.BytesIO()
        im.save(b, format='WEBP', lossless=True, method=4)
        open(os.path.join(PICS, qid + '.webp'), 'wb').write(b.getvalue())
        res.append((qid, problem))
    return res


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
    # typed editions first, so a question that has typed text never becomes a picture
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

    out = {s: [] for s in slugs}
    papers, seen, jobs, letters = {}, {}, {}, {}
    n = dict(text=0, picture=0, cancelled=0, in_app=0)
    for s in slugs:
        for f in (s + '-english', s):
            ts = load(TAGS + f + '_ts.json') if f.endswith('-english') and os.path.exists(TAGS + f + '_ts.json') else None
            rows = blocks.get(f, [])
            passages = [x for x in rows if x.get('passage')]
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
                else:
                    if ts:
                        pdf, pi, clip = TAGS + f + '_typeset.pdf', ts[qid]['pi'], ts[qid]['clip']
                    else:
                        pdf, pi, clip = source_pdf(x['pid']), x['pi'], x['clip']
                    jobs.setdefault(pdf, []).append((qid, pi, clip))
                    q['images'] = [qid]
                    for p in passages:              # reading passage printed above a group of questions
                        r = re.search(r'Q(\d+)-(\d+)', p['passage'])
                        if p['pid'] == x['pid'] and r and int(r[1]) <= x['q'] <= int(r[2]):
                            q['images'].insert(0, p['key'])
                            if not any(j[0] == p['key'] for j in jobs[pdf]):
                                jobs[pdf].append((p['key'], p['pi'], p['clip']))
                    q['medium'] = 'E' if ts or s == 'general-english' or x['pid'].endswith('-E') else 'M'
                    n['picture'] += 1
                out[s].append(q)
                seen[k] = q
                papers.setdefault(x['pid'], {'id': x['pid'], 'paperCode': x['code'].split(' (')[0],
                                             'date': x['date'], 'post': posts.get(x['code'], '')})

    # draw only new or changed pictures
    os.makedirs(PICS, exist_ok=True)
    old = load(CACHE) if os.path.exists(CACHE) else {}
    new, todo = {}, []
    for pdf, items in jobs.items():
        mt = 'x' if not os.path.exists(pdf) else str(os.path.getsize(pdf))
        need = []
        for it in items:
            fp = hashlib.md5(json.dumps([os.path.basename(pdf), mt, it[1], [round(c, 1) for c in it[2]], PX, LOOK]).encode()).hexdigest()[:12]
            new[it[0]] = fp
            if old.get(it[0]) != fp or not os.path.exists(os.path.join(PICS, it[0] + '.webp')):
                need.append(it)
        for i in range(0, len(need), 150):
            todo.append((pdf, need[i:i + 150]))
    bad = []
    with ProcessPoolExecutor(6) as ex:
        for res in ex.map(draw, todo):
            bad += [r for r in res if r[1]]
    drop = {b[0] for b in bad}
    for qid, why in bad:
        print('LEFT OUT', qid, why)
        new.pop(qid, None)
        fn = os.path.join(PICS, qid + '.webp')
        if os.path.exists(fn):
            os.remove(fn)
    for s in slugs:
        out[s] = [q for q in out[s] if not drop & set(q.get('images', []))]
    from PIL import Image
    dims = {}
    for i in new:
        with Image.open(os.path.join(PICS, i + '.webp')) as im:
            dims[i] = im.size
    for q in {id(q): q for s in slugs for q in out[s]}.values():   # ?v= so a corrected picture replaces the phone's cached copy
        if 'images' in q:
            q['images'] = [{'src': f'{i}.webp?v={new[i]}', 'w': dims[i][0], 'h': dims[i][1]} for i in q['images']]
    for fn in os.listdir(PICS):                     # pictures no question uses any more
        if fn[:-5] not in new:
            os.remove(os.path.join(PICS, fn))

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
    json.dump(new, open(CACHE, 'w', encoding='utf-8'), indent=0)
    size = sum(os.path.getsize(os.path.join(PICS, f)) for f in os.listdir(PICS))
    print('already in app', n['in_app'], '| added as text', n['text'], '| as picture', n['picture'] - len(drop),
          '| cancelled by PSC, left out', n['cancelled'], '| kept as printed (tables, drawings)', sum(w > PX * 0.62 for w, _ in dims.values()), '| pictures drawn now', sum(len(t[1]) for t in todo),
          f'| all pictures {size / 1e6:.0f} MB')
    build.main()


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
