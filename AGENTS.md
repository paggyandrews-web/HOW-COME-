## Imported Claude Cowork project instructions

## Full 100 (raw PSC papers) — standing rules from the owner

- Source folder: `C:\CORNER STONE\COMBINED PDF\QUESTIONS AND FINAL ANSWER KEY MALAYALAM`.
- Skip online exams: any file with `OL` in the name.
- **No explanations** for Full 100 papers, ever. No translation. PSC's Final Answer Key is the
  source of truth — never second-guess or correct it.
- Use the converter in `tools/full100/` (these PDFs are Shree-Lipi text, not scans):
  `python batch.py survey`, then `python batch.py draft CODE...`. Hand fixes for maths/tables go
  in `tools/full100/overrides.json`, read from the page images (`crop_q.py`).
- Per batch: `check_drafts.py` (completeness, key re-read, sheet deletions, stray/garbled text,
  leaks), `verify_opts.py drafts` (option order), `triage.py` (which flags need an image),
  `mathsus.py` + `drawn.py CODE...` (scrambled maths; fractions/roots drawn as strokes, which the
  text layer silently drops), `coverage.py CODE...` (dropped lines), `leakopt.py` (prose stuck on
  a numeric option), `underlines.py` (underlined words the converter misses; mark as `__word__`
  after checking the image), then `add_drafts.py`. Record hand fixes with `ov.py` (`ov.set` / `ov.sub`).
  Kartika-font papers are decoded by `kartika.py` (needs `C:/Windows/Fonts/kartika.ttf`). After any converter change run `regress.py` (re-converts live papers; `--apply`).
- Side-by-side booklets (English page, then the Malayalam page of the same questions) are allowed since 27 Dec 2026:
  add the code to `FACING` in `facing.py`; the converter then reads the Malayalam pages and the pages printed once.
- Verify every batch before adding: 100 questions with 4 options each, no stray characters,
  answers re-checked with `verify_key.py`, deleted questions match `Full Papers List.xlsx`,
  one random question per paper compared with its page image.
- Work in batches of ~10 papers without asking between batches; stop only if something looks wrong.
- Commit each batch separately (only `src/data/fullPapers.json`, `src/data/fullQuestions.json`,
  `tools/full100/`). Never stage the owner's unrelated changes (e.g. `shop-setup/`).
- Approved to push to GitHub (`git push`, same effect as `push.bat`) when a run of batches is done,
  which deploys the site and the Android WebView app via Vercel.
