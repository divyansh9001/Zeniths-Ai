"""ZENITHS AI — Repository Smoke Test

Checks:
1. All local href/src references in root *.html files resolve to existing files.
2. All Markdown image links in docs/*.md resolve to existing files.
3. Python syntax compiles cleanly for main.py.
4. JavaScript syntax passes `node --check` for js/*.js (when Node is installed).
"""

from pathlib import Path
import py_compile
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
EXTERNAL_PREFIXES = ("http://", "https://", "#", "mailto:", "data:", "javascript:")


def check_html_refs() -> list[str]:
    errors = []
    attr_re = re.compile(r'(?:href|src)="([^"]+)"')
    for html_file in sorted(ROOT.glob("*.html")):
        text = html_file.read_text(encoding="utf-8")
        for ref in attr_re.findall(text):
            if ref.startswith(EXTERNAL_PREFIXES):
                continue
            target = ref.split("?", 1)[0].split("#", 1)[0]
            if target and not (ROOT / target).exists():
                errors.append(f"BROKEN HTML REF: {html_file.name} -> {ref}")
    return errors


def check_doc_images() -> list[str]:
    errors = []
    img_re = re.compile(r"!\[[^\]]*\]\(([^)]+)\)")
    for md_file in sorted((ROOT / "docs").glob("*.md")):
        text = md_file.read_text(encoding="utf-8")
        for ref in img_re.findall(text):
            if ref.startswith(("http://", "https://")):
                continue
            resolved = (md_file.parent / ref).resolve()
            if not resolved.exists():
                errors.append(f"BROKEN DOC IMAGE: docs/{md_file.name} -> {ref}")
    return errors


def check_python_syntax() -> list[str]:
    try:
        py_compile.compile(str(ROOT / "main.py"), doraise=True)
        return []
    except py_compile.PyCompileError as exc:
        return [f"PYTHON SYNTAX ERROR: {exc}"]


def check_js_syntax() -> list[str]:
    node = shutil.which("node")
    if not node:
        print("SKIP: node not installed, skipping JS syntax check.")
        return []
    errors = []
    for js_file in sorted((ROOT / "js").glob("*.js")):
        res = subprocess.run([node, "--check", str(js_file)], capture_output=True, text=True)
        if res.returncode != 0:
            errors.append(f"JS SYNTAX ERROR in js/{js_file.name}: {res.stderr.strip()}")
    return errors


def main() -> int:
    errors = []
    errors.extend(check_html_refs())
    errors.extend(check_doc_images())
    errors.extend(check_python_syntax())
    errors.extend(check_js_syntax())

    if errors:
        for err in errors:
            print(err)
        print(f"\nFAILED: {len(errors)} error(s) found.")
        return 1

    print("PASS: All HTML refs, doc images, Python syntax, and JS syntax checks succeeded.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

