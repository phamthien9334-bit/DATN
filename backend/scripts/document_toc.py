"""Read paper titles, authors and sections from a proceedings' table of contents.

The table of contents is a text-based PDF. Its text is extracted with the
`pdftotext` tool (poppler). An entry is a title with a page number, followed
by its author lines. A line that is neither is a section heading.

Two layouts occur: the page number on the last line of the title, or on the
first. Some files indent the author lines, which then tells them apart.
"""
import difflib
import re
import shutil
import subprocess
import tempfile
import unicodedata
import urllib.request
from pathlib import Path

CONNECTORS = {"and", "of", "in", "for", "the", "to", "on", "with", "by", "from", "a", "an", "as", "at", "-", ":", "its"}
NAME_PARTICLES = {"and", "bin", "binti", "van", "de", "del", "der", "la", "dos", "da", "y", "von", "et", "al"}
SKIP_LINE = re.compile(r"^(\d+|page|contents|table of contents)$", re.I)
DEBUG = False
PAGE = re.compile(r"\s(\d{1,3})$")
FRONT_LINE = re.compile(r"^(preface|foreword|contents)$", re.I)
STOP_WORDS = CONNECTORS | NAME_PARTICLES | {"cassava", "dr", "prof", "ir", "the"}


def plain(text):
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9 ]+", " ", text.lower()).split()


def tidy(text):
    text = text.replace("\u2013", "-")
    text = re.sub(r"\s*[\ufffd.]{3,}\s*", " ... ", text)
    text = re.sub(r"(?<=\w)\ufffd(?=s\b)", "'", text)  # CIAT's
    text = re.sub(r"(?<=\w)\ufffd(?=\w)", "-", text)
    text = re.sub(r"(^|\s)\ufffd(?=\w)", r'\1"', text)
    text = re.sub(r"(?<=\w)\ufffd", '"', text)
    text = text.replace("\ufffd", "-")
    text = re.sub(r",\s*,", ",", text)
    text = re.sub(r"\s+", " ", text).strip(" ,")
    return re.sub(r"\s+-\s*$", "", text)


def pdf_text(file_id):
    """Download one Drive PDF and return its text, or None without pdftotext."""
    if not shutil.which("pdftotext"):
        return None
    with tempfile.TemporaryDirectory() as folder:
        pdf = Path(folder) / "toc.pdf"
        urllib.request.urlretrieve(f"https://drive.google.com/uc?export=download&id={file_id}", pdf)
        result = subprocess.run(["pdftotext", "-enc", "UTF-8", "-layout", str(pdf), "-"], capture_output=True)
    return result.stdout.decode("utf-8", "replace") if result.returncode == 0 else None


def read_lines(text):
    """Return [{text, page, indent}] without blank lines and page furniture.

    A trailing number counts as a page only if pages do not go backwards, so
    "Plans for Phase 2" keeps its 2.
    """
    rows = []
    last_page = 0
    for raw in text.splitlines():
        body = raw.rstrip()
        page = PAGE.search(body)
        if page and int(page.group(1)) < last_page:
            page = None
        if page:
            last_page = int(page.group(1))
            body = body[: page.start()].rstrip()
        line = tidy(body)
        if not line or SKIP_LINE.match(line) or (page is None and FRONT_LINE.match(line)):
            continue
        if body.endswith(","):
            line += ","
        rows.append({
            "text": line,
            "page": int(page.group(1)) if page else None,
            "indent": len(raw) - len(raw.lstrip(" ")),
        })
    return rows


def title_words(rows):
    words = set()
    for row in rows:
        if row["page"] is not None:
            words.update(w for w in plain(row["text"]) if len(w) > 2)
    return words


def is_author(row, vocabulary, strict=False):
    if row["page"] is not None or re.search(r"\d", row["text"]):
        return False
    words = re.findall(r"[^\W\d_][\w'.-]*", row["text"])
    if not words:
        return False
    if any(w[0].islower() and w.lower() not in NAME_PARTICLES for w in words):
        return False
    names = [w for w in words if w.lower() not in NAME_PARTICLES]
    known = sum(1 for w in names if (plain(w) or [""])[0] in vocabulary)
    if strict:
        return known == 0
    return known / max(len(names), 1) < 0.5


def joins(previous, current):
    """Whether `current` continues the title line `previous`."""
    words = previous.lower().split()
    if words and (words[-1] in CONNECTORS or previous.endswith((",", ":", "-"))):
        return True
    if current[:1].islower() or current[:1] in "\"'(":
        return True
    # A long line was wrapped; a section heading is short.
    return len(previous) >= 64 or (len(previous) >= 55 and len(current) < 45)


def parse_entries(text):
    """Return [{title, authors, section, page}] in table-of-contents order."""
    rows = read_lines(text)
    vocabulary = title_words(rows)
    indented = [r for r in rows if r["page"] is None and r["indent"] >= 4]
    by_indent = len(indented) >= 0.2 * len(rows)
    for row in rows:
        if by_indent:
            row["author"] = row["page"] is None and row["indent"] >= 4
        else:
            row["author"] = is_author(row, vocabulary)

    # Page on the first title line when continuations follow page lines.
    after = before = 0
    for index, row in enumerate(rows):
        if row["page"] is None:
            continue
        if index + 1 < len(rows) and not rows[index + 1]["author"] and rows[index + 1]["page"] is None \
                and joins(row["text"], rows[index + 1]["text"]):
            after += 1
        if index > 0 and not rows[index - 1]["author"] and rows[index - 1]["page"] is None \
                and joins(rows[index - 1]["text"], row["text"]):
            before += 1
    page_first = after > before
    if DEBUG:
        print("page_first", page_first, after, before, "by_indent", by_indent)

    entries, pending, section = [], [], None
    current, state = None, None
    for index, row in enumerate(rows):
        following = rows[index + 1] if index + 1 < len(rows) else None
        if row["page"] is not None:
            title = [row["text"]]
            if not page_first:
                start = len(pending)
                while start > 0 and joins(pending[start - 1], title[0] if start == len(pending) else pending[start]):
                    start -= 1
                title = pending[start:] + title
                pending = pending[:start]
            if pending:
                section = " ".join(pending)
            pending = []
            current = {"title": title, "authors": [], "section": section, "page": row["page"]}
            entries.append(current)
            state = "title"
            continue
        if current is None:
            pending.append(row["text"])
            continue
        if state == "title":
            name_like = "," in row["text"] or re.search(r"\b[A-Z]\.", row["text"])
            continues = joins(current["title"][-1], row["text"]) or (following and following["author"])
            if page_first and continues and not (row["author"] and name_like) and (
                not row["author"] or (following and following["author"])
            ):
                current["title"].append(row["text"])
                continue
            text = row["text"]
            if row["author"] or "," in text or re.search(r"\b[A-Z]\.", text) or re.match(r"(Dr|Prof|Ir)\b", text):
                current["authors"].append(text)
                state = "authors"
                continue
        elif state == "authors":
            last = current["authors"][-1]
            strong = row["author"] if by_indent else is_author(row, vocabulary, strict=True)
            if strong or last.endswith(",") or re.search(r"\band$", last) or row["text"].startswith("and "):
                current["authors"].append(row["text"])
                continue
        state = "section"
        pending.append(row["text"])
    return [
        {
            "title": tidy(" ".join(e["title"])),
            "authors": tidy(" ".join(e["authors"])),
            "section": tidy(e["section"]) if e["section"] else None,
            "page": e["page"],
        }
        for e in entries
    ]


def handbook_chapters(text):
    """Return {chapter number: {title, authors}} from the handbook's contents."""
    text = re.split(r"\n\s*Colou?r Photos\s*\n", text)[0]
    chapters = {}
    current = None
    for row in read_lines(text):
        match = re.match(r"Chapter (\d+)\.\s*(.*)$", row["text"])
        if match:
            current = {"title": [match.group(2)], "authors": [], "done": row["page"] is not None}
            chapters[int(match.group(1))] = current
        elif current and not current["done"]:
            current["title"].append(row["text"])
            current["done"] = row["page"] is not None
        elif current:
            current["authors"].append(row["text"])
    return {
        number: {"title": tidy(" ".join(c["title"])), "authors": tidy(" ".join(c["authors"]))}
        for number, c in chapters.items()
    }


def _tokens(text):
    return [w for w in plain(text) if w not in STOP_WORDS and len(w) > 1]


def similarity(name, entry):
    """Share of the file name's words found in the entry's authors and title."""
    words = _tokens(name)
    if not words:
        return 0.0
    target = _tokens(entry["authors"] + " " + entry["title"])
    hits = 0
    for word in words:
        if word in target or any(difflib.SequenceMatcher(None, word, t).ratio() >= 0.85 for t in target):
            hits += 1
    score = hits / len(words)
    lead = _tokens(re.split(r",| and ", entry["authors"])[0])
    if lead and any(w in lead for w in words[:3]):
        score += 0.3  # The file name usually starts with the first author.
    elif lead and not any(w in _tokens(entry["authors"]) for w in words[:3]):
        score *= 0.6
    return score


def match_papers(entries, names, threshold=0.5):
    """Pair file names with entries, keeping both in order where possible.

    Returns a list as long as `names`, each an entry or None.
    """
    rows, cols = len(names), len(entries)
    score = [[similarity(n, e) for e in entries] for n in names]
    best = [[0.0] * (cols + 1) for _ in range(rows + 1)]
    for i in range(1, rows + 1):
        for j in range(1, cols + 1):
            take = best[i - 1][j - 1] + score[i - 1][j - 1] if score[i - 1][j - 1] >= threshold else -1
            best[i][j] = max(best[i - 1][j], best[i][j - 1], take)
    found = [None] * rows
    used = set()
    i, j = rows, cols
    while i > 0 and j > 0:
        s = score[i - 1][j - 1]
        if s >= threshold and best[i][j] == best[i - 1][j - 1] + s:
            found[i - 1] = entries[j - 1]
            used.add(j - 1)
            i, j = i - 1, j - 1
        elif best[i][j] == best[i - 1][j]:
            i -= 1
        else:
            j -= 1
    for i, name in enumerate(names):  # Files numbered out of order.
        if found[i] is None:
            options = [(score[i][j], j) for j in range(cols) if j not in used and score[i][j] >= threshold + 0.1]
            if options:
                _, j = max(options)
                found[i] = entries[j]
                used.add(j)
    return found
