"""Re-wrap a question picture for a phone screen: the original printed words are moved onto
narrower lines, never redrawn. Returns None when the layout must stay as printed (tables,
match-the-following, diagrams, options that wrap inside columns): the app shows those whole.

Works on ink only, so it does not depend on the PDF's font encoding.
All lengths below are in PDF points; S = pixels per point of the picture.
"""
import numpy as np

W_OUT = 300      # line width of the phone picture
WORD = 2.0       # white gap that separates two words
WIDE = 26        # white gap that separates two option columns
DARK = 170


def runs(mask, join):
    """[(start, end)] of True stretches, stretches closer than `join` px merged."""
    idx = np.flatnonzero(mask)
    if not len(idx):
        return []
    cut = np.flatnonzero(np.diff(idx) > join + 1)
    return list(zip(idx[np.r_[0, cut + 1]], idx[np.r_[cut, len(idx) - 1]] + 1))


def lines_of(ink, S):
    """Printed lines. Thin strips (dots, vowel signs, fraction bars) belong to the nearest line."""
    rows = runs(ink.any(1), 0)
    big = [list(r) for r in rows if r[1] - r[0] >= 5 * S]
    if not big:
        return None
    for a, b in rows:
        if b - a >= 5 * S:
            continue
        d = [min(abs(a - y1), abs(y0 - b)) if (a >= y1 or b <= y0) else 0 for y0, y1 in big]
        i = int(np.argmin(d))
        if d[i] > 5 * S:
            return None
        big[i] = [min(big[i][0], a), max(big[i][1], b)]
    big.sort()
    out = [big[0]]
    for r in big[1:]:
        if r[0] < out[-1][1]:
            out[-1][1] = max(out[-1][1], r[1])
        else:
            out.append(r)
    return out


def reflow(g, S):
    """g = grey picture (2-D uint8 array) cropped to its ink -> new array, or None."""
    ink = g < DARK
    W = g.shape[1]
    if W <= W_OUT * S:
        return g
    L = lines_of(ink, S)
    if L is None or max(b - a for a, b in L) > 34 * S:      # a figure or a tall formula
        return None
    hs = sorted(b - a for a, b in L)
    if hs[-1] > 1.7 * hs[len(hs) // 4] and hs[-1] > 19 * S:
        return None
    rows = []
    for y0, y1 in L:
        band = ink[y0:y1]
        # a long rule or a box side means a table or a drawing (fill-in blanks are shorter)
        if max((b - a for r in band for a, b in runs(r, 0)), default=0) > 95 * S:
            return None
        words = runs(band.any(0), int(WORD * S))
        # two tightly set lines read as one would mix their words: then some word ends above where another starts
        ext = []
        for a, b in words:
            v = np.flatnonzero(band[:, a:b].any(1))
            if v[-1] - v[0] >= 3.5 * S:
                ext.append((v[0], v[-1]))
        if ext and max(t for t, _ in ext) > min(b for _, b in ext) - 1.5 * S:
            return None
        gaps = [words[i + 1][0] - words[i][1] for i in range(len(words) - 1)]
        rows.append(dict(y0=y0, y1=y1, words=words, gaps=gaps, x0=words[0][0], x1=words[-1][1],
                         wide=[i for i, v in enumerate(gaps) if v >= WIDE * S]))
    # the question number is followed by a gap: not an option column
    if rows[0]['wide'] and rows[0]['wide'][0] == 0 and rows[0]['words'][0][1] < 32 * S:
        rows[0]['wide'] = rows[0]['wide'][1:]
    wide = [i for i, r in enumerate(rows) if r['wide']]
    if wide:
        if len(wide) > 2 or wide[-1] != len(rows) - 1 or wide[-1] - wide[0] != len(wide) - 1:
            return None
        if len(wide) == 2 and abs(rows[wide[0]]['x0'] - rows[wide[1]]['x0']) > 5 * S:
            return None
    for a, b in zip(rows, rows[1:]):
        if b['x0'] > 0.4 * W:                               # text that hangs under a right-hand column
            return None
        if b['x0'] > a['x0'] + 6 * S and a is not rows[0]:  # options wrapping side by side
            for i, v in enumerate(a['gaps']):
                if v < 7 * S or a['words'][i][1] < 0.3 * W:
                    continue
                for j, u in enumerate(b['gaps']):
                    lo, hi = max(a['words'][i][1], b['words'][j][1]), min(a['words'][i + 1][0], b['words'][j + 1][0])
                    if u >= 7 * S and hi - lo > 4 * S:
                        return None

    right = max(r['x1'] for r in rows)
    space = 4.2 * S
    out, cur, x, lead = [], [], 0.0, 0.0     # out = finished lines, cur = [(row, word, x)]
    WO = W_OUT * S

    def flush():
        nonlocal cur
        if cur:
            out.append(cur)
        cur = []

    text_x = None                             # where the text of the current paragraph starts on the page
    for n, r in enumerate(rows):
        ws, gp = r['words'], r['gaps']
        prev = rows[n - 1] if n else None
        cont = bool(n) and prev['x1'] > right - 0.12 * W and not prev['wide'] and not r['wide'] \
            and text_x is not None and abs(r['x0'] - text_x) < 5 * S
        # label ("61.", "(A)", "ii.") = a short first word followed by a clear gap
        lab = bool(gp) and (ws[0][1] - ws[0][0]) < 24 * S and gp[0] > 5.5 * S
        if not cont:
            flush()
            left = min(r['x0'] * 0.45, 26 * S) if n else 0
            lead, x = left, left
            text_x = ws[1][0] if lab else r['x0']
        for i, (a, b) in enumerate(ws):
            w = b - a
            if w > WO:
                return None
            if i:
                if (i - 1) in r['wide']:       # next option column starts its own line
                    flush()
                    lead = x = min(r['x0'] * 0.45, 26 * S)
                else:
                    x += min(gp[i - 1], 9 * S if (i == 1 and lab and not cont) else 7 * S if gp[i - 1] > 11 * S else space)
            elif cont and cur:
                x += space
            if cur and x + w > WO:
                flush()
                x = lead + (min(ws[1][0] - ws[0][0], 24 * S) if lab and not cont else hang)
            if i == 0 and not cont:
                hang = min(ws[1][0] - ws[0][0], ws[0][1] - ws[0][0] + 9 * S) if lab else 0
            cur.append((r, (a, b), x))
            x += w
    flush()

    H = []
    y = 2 * S
    for ln in out:
        tops = [r['y0'] for r, _, _ in ln]
        h = max(r['y1'] - r['y0'] for r, _, _ in ln)
        H.append((ln, y, h))
        y += h + 5 * S
    res = np.full((int(y), int(WO) + 2), 255, np.uint8)
    for ln, y, h in H:
        # words from two printed lines are set on a common baseline: the row where most ink ends
        bases = {id(r): base(ink[r['y0']:r['y1']]) for r, _, _ in ln}
        top = max(bases.values())
        for r, (a, b), x in ln:
            t = int(y + top - bases[id(r)])
            src = g[r['y0']:r['y1'], a:b]
            need = t + src.shape[0]
            if need > res.shape[0]:
                res = np.vstack([res, np.full((need - res.shape[0] + 2, res.shape[1]), 255, np.uint8)])
            dst = res[t:need, int(x):int(x) + (b - a)]
            np.minimum(dst, src[:, :dst.shape[1]], out=dst)
    # proof that no word was lost or printed over another: the same amount of ink as before
    if abs(int((res < DARK).sum()) - int(ink.sum())) > 0:
        return None
    ys, xs = np.where(res < DARK)
    return res[max(0, ys.min() - 4):ys.max() + 5, :xs.max() + 5]


def base(band):
    """Baseline of a printed line: the biggest drop in ink from one row to the next, lower half."""
    n = band.sum(1).astype(int)
    h = len(n)
    s = h // 2
    d = n[s:-1] - n[s + 1:]
    return s + int(np.argmax(d)) + 1 if len(d) else h
