# Contributing to ZENITHS AI

Thank you for helping improve ZENITHS AI!

## Repository Layout Rules
- Keep stylesheets inside `css/`
- Keep client-side scripts inside `js/`
- Keep SVG logos, icons, and circuit diagrams inside `assets/` (diagrams in `assets/diagrams/`)
- Keep documentation inside `docs/`
- Do not commit duplicate backup HTML files (`*-backup.html`, `*.original_backup`), trained `.pkl`/`.joblib` models, or secrets/tokens

## Local Verification
Before committing, run:

```bash
python tests/smoke_check.py
```

This checks all HTML asset/script/link paths, documentation image links, Python syntax (`main.py`), and JavaScript syntax (`js/*.js`).

## Branch & PR Workflow
1. Create a feature branch (`git checkout -b fix/my-change`).
2. Keep changes focused and update relevant docs under `docs/` if behavior or layout changes.
3. Run `python tests/smoke_check.py` and confirm it prints `PASS`.
4. Open a pull request describing what changed and why.

