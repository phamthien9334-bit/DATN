"""Build the document library data from the shared "Cassava Publications" folder.

Run from backend/:
    python scripts/import_drive_documents.py

It reads the public Google Drive folder and writes
frontend/src/data/documents.json. The files stay on Google Drive: the page
shows them through Drive's reader and stores no copies. Run it again when the
folder changes.

The unit is the publication, the way a library catalogues it: a book, a
workshop proceedings, an article or poster, a fact-sheet series or a report.
A publication split into several files lists them as its parts. Each part gets
up to two of six shared topics and the countries it is about, so readers can
filter across all publications at once.

Paper titles of proceedings whose files are named only after the author are
read from the proceedings' table of contents. That needs `pdftotext` (poppler);
without it the script warns and those papers keep the author as their label.
"""
import html
import json
import re
import shutil
import sys
import urllib.request
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import document_toc  # noqa: E402

ROOT_FOLDER = "1JiyxbZPTpmaZLv2OhlVVbK3p-188J_2U"
OUTPUT = Path(__file__).resolve().parents[2] / "frontend" / "src" / "data" / "documents.json"

# Folder -> (kind, year, place vi, place en, title vi, title en). Others are skipped.
# kind: proceedings | handbook | factsheets | topic
COLLECTIONS = {
    "1st Regional Workshop - Bangkok 1984": ("proceedings", 1984, "Bangkok, Thái Lan", "Bangkok, Thailand", "Hội thảo sắn châu Á lần 1", "1st Asian Cassava Workshop"),
    "2nd Regional Workshop - Rayong 1987": ("proceedings", 1987, "Rayong, Thái Lan", "Rayong, Thailand", "Hội thảo sắn châu Á lần 2", "2nd Asian Cassava Workshop"),
    # The folder says 1980, but the proceedings file and the workshop are from 1990.
    "3rd Regional Workshop - Malang 1980": ("proceedings", 1990, "Malang, Indonesia", "Malang, Indonesia", "Hội thảo sắn châu Á lần 3", "3rd Asian Cassava Workshop"),
    "4th Regional Workshop - Trivandrum 1993": ("proceedings", 1993, "Trivandrum, Ấn Độ", "Trivandrum, India", "Hội thảo sắn châu Á lần 4", "4th Asian Cassava Workshop"),
    "5th Regional Workshop - Hainan 1996": ("proceedings", 1996, "Hải Nam, Trung Quốc", "Hainan, China", "Hội thảo sắn châu Á lần 5", "5th Asian Cassava Workshop"),
    "6th Regional Workshop - Ho Chi Minh City 2000": ("proceedings", 2000, "TP. Hồ Chí Minh, Việt Nam", "Ho Chi Minh City, Vietnam", "Hội thảo sắn châu Á lần 6", "6th Asian Cassava Workshop"),
    "7th Regional Workshop - Bangkok 2002": ("proceedings", 2002, "Bangkok, Thái Lan", "Bangkok, Thailand", "Hội thảo sắn châu Á lần 7", "7th Asian Cassava Workshop"),
    "8th Regional Workshop - Vientiane 2008": ("proceedings", 2008, "Viêng Chăn, Lào", "Vientiane, Laos", "Hội thảo sắn châu Á lần 8", "8th Asian Cassava Workshop"),
    "9th Regional Workshop - Nanning 2011": ("proceedings", 2011, "Nam Ninh, Trung Quốc", "Nanning, China", "Hội thảo sắn châu Á lần 9", "9th Asian Cassava Workshop"),
    "4. Cassava Handbook - A Reference Manual 2012": ("handbook", 2012, "", "", "Sổ tay cây sắn, tài liệu tham khảo 2012", "Cassava Handbook, a reference manual 2012"),
    "5 Vietnam Cassava Survey Workshop - 1992": ("proceedings", 1992, "Hà Nội, Việt Nam", "Hanoi, Vietnam", "Hội thảo điều tra sắn Việt Nam", "Vietnam Cassava Survey Workshop"),
    "6. Cassava Starch Workshop - Nanning 1996": ("proceedings", 1996, "Nam Ninh, Trung Quốc", "Nanning, China", "Hội thảo tinh bột sắn", "Cassava Starch Workshop"),
    "7. Integrated Cassava-Based Cropping Systems - Thai Nguyen 2003": ("proceedings", 2003, "Thái Nguyên, Việt Nam", "Thai Nguyen, Vietnam", "Hệ thống canh tác tổng hợp dựa trên cây sắn", "Integrated Cassava-Based Cropping Systems"),
    "8. Use of Cassava Roots and Leaves - Thua Thien Hue 2005": ("proceedings", 2005, "Thừa Thiên Huế, Việt Nam", "Thua Thien Hue, Vietnam", "Sử dụng củ và lá sắn làm thức ăn chăn nuôi", "Use of Cassava Roots and Leaves for Animal Feeding"),
    "2a. Factsheets - Lao PDR": ("factsheets", 2012, "Lào", "Laos", "Bộ tờ thông tin kỹ thuật sắn tại Lào", "Cassava fact sheets for Laos"),
    "2b. Factsheets - Cambodia": ("factsheets", 2012, "Campuchia", "Cambodia", "Bộ tờ thông tin kỹ thuật sắn tại Campuchia", "Cassava fact sheets for Cambodia"),
    "9. Genetic Resources": ("topic", None, "", "", "", ""),
    "10. Genetics, Breeding and Biotechnology": ("topic", None, "", "", "", ""),
    "11. Crop Management and Propagation": ("topic", None, "", "", "", ""),
    "12. Pest_Management": ("topic", None, "", "", "", ""),
    "13. Root Quality and Post Harvest": ("topic", None, "", "", "", ""),
    "14. CIAT Reports Pamphlets and Fact Sheets": ("topic", None, "", "", "", ""),
}

# The topic a single-article folder stands for.
FOLDER_TOPIC = {
    "9. Genetic Resources": "varieties",
    "10. Genetics, Breeding and Biotechnology": "varieties",
    "11. Crop Management and Propagation": "agronomy",
    "12. Pest_Management": "pests",
    "13. Root Quality and Post Harvest": "processing",
}

# Proceedings kept as one large file: their main subjects.
SINGLE_TOPICS = {
    "1st Regional Workshop - Bangkok 1984": ["country", "socioeconomic"],
    "2nd Regional Workshop - Rayong 1987": ["varieties", "agronomy"],
    "3rd Regional Workshop - Malang 1980": ["varieties", "agronomy"],
    "4th Regional Workshop - Trivandrum 1993": ["varieties", "agronomy"],
    "5th Regional Workshop - Hainan 1996": ["varieties", "agronomy"],
    "5 Vietnam Cassava Survey Workshop - 1992": ["country", "socioeconomic"],
    "6. Cassava Starch Workshop - Nanning 1996": ["processing"],
}

# Worth reading first: the reference book, the workshops held in Vietnam and
# the practical fact sheets.
FEATURED = {
    "4. Cassava Handbook - A Reference Manual 2012",
    "6th Regional Workshop - Ho Chi Minh City 2000",
    "5 Vietnam Cassava Survey Workshop - 1992",
    "7. Integrated Cassava-Based Cropping Systems - Thai Nguyen 2003",
    "8. Use of Cassava Roots and Leaves - Thua Thien Hue 2005",
    "2a. Factsheets - Lao PDR",
    "2b. Factsheets - Cambodia",
}

# Front matter, recognised by name. Preface and contents open from the
# publication's header, the rest goes under "appendix"; covers are dropped.
FRONT_MATTER = [
    (r"inside front cover", None),
    (r"inside back cover", None),
    (r"cover", None),
    (r"title page", None),
    (r"preface", "preface"),
    (r"table of contents", "contents"),
    (r"workshop program", "program"),
    (r"abbreviations|abreviations", "abbreviations"),
    (r"participants", "participants"),
    (r"^photos", "photos"),
    (r"results of soil analyses", "soil_analyses"),
]
APPENDIX_ORDER = ["program", "abbreviations", "participants", "photos", "soil_analyses"]

# Proceedings whose paper files are named only after the author.
AUTHOR_ONLY = {
    "6th Regional Workshop - Ho Chi Minh City 2000",
    "7th Regional Workshop - Bangkok 2002",
    "7. Integrated Cassava-Based Cropping Systems - Thai Nguyen 2003",
    "8. Use of Cassava Roots and Leaves - Thua Thien Hue 2005",
}
# Proceedings whose file names are shortened titles; the contents give the full one.
FROM_CONTENTS = AUTHOR_ONLY | {"8th Regional Workshop - Vientiane 2008"}

# File names cut short or misspelt in the folder, completed by hand.
TITLE_FIXES = {
    "Cassava_in_Asia_Its_Potential_and_Resear.pdf": "Cassava in Asia: Its Potential and Research Development Needs",
}
WORD_FIXES = [(r"\bAdjusment\b", "Adjustment"), (r"\bResistence\b", "Resistance"), (r"\bselecction\b", "selection"),
              (r"\bdeveopments\b", "developments"), (r"\bprodect\b", "project"), (r"\blivelyhoods\b", "livelihoods"),
              (r"\bland land\b", "land, land"), (r"\btras\b", "tres")]

TOPIC_WORDS = {
    "varieties": ["breed", "variet", "germplasm", "genetic", "genes", "gene ", "cultivar", "clone", "hybrid", "inbreeding",
                  "heterosis", "biotechnolog", "molecular", "marker", "tissue culture", "in vitro", "cryopreserv",
                  "conservation", "transgen", "embryo", "core collection", "provitamin", "carotene", "yield traits",
                  "variabilidad", "cultivos de tejidos", "conservacion", "coleccion", "crop improvement",
                  "micro-propagation", "phytoene", "promoter", "planting material", "access and benefit"],
    "agronomy": ["agronom", "soil", "fertili", "nutrient", "erosion", "intercrop", "planting", "cropping system", "mycorrhiza",
                 "weed", "spacing", "harvest practices", "crop duration", "land preparation", "growth model", "mechaniz",
                 "crop management", "growth and development", "dry matter", "propagation", "seed", "missing plants",
                 "experiment", "leaf production", "climate", "organic", "npk", "n, p and k", "micronutrient",
                 "nutritional problems", "rainfall", "date of planting", "energy source", "farming system"],
    "pests": ["pest", "disease", "mealybug", "whitefly", "virus", "mosaic", "frogskin", "phytoplasma", "insect", "mite",
              "parasit", "anagyrus", "biological control", "cuero de sapo", "vector", "health certification", "sanitaria",
              "threats", "resistance to", "anthelmintic"],
    "processing": ["starch", "processing", "process", "feed", "pig", "livestock", "animal", "ruminant", "poultry", "swine",
                   "silage", "ensil", "ethanol", "bio-", "biofuel", "flour", "product", "food", "utiliz", "post-harvest",
                   "post harvest", "cyanide", "nutrition", "dairy", "plastic", "quality", "monogastric", "grates",
                   "chemicals", "industrial", "uses of cassava", "use of cassava", "tapioca", "dried cassava", "foliage",
                   "cassava roots and leaves", "cassava leaves", "leaf silage"],
    "socioeconomic": ["farmer", "participatory", "fpr", "adoption", "impact", "extension", "socio", "econom", "market",
                      "trade", "policy", "livelihood", "contract farming", "survey", "strategy", "partnership",
                      "collaboration", "project", "perception", "constraints", "benefit-sharing", "initiative",
                      "transfer", "income", "subsector", "annual report", "program synthesis", "promise",
                      "eco-efficiency", "lessons", "consortium", "dissemination", "distribution of", "flowchart",
                      "opening", "welcome", "keynote", "remarks", "case study", "village", "success"],
    "country": ["present situation", "current situation", "future potential", "cassava in asia", "production and utilization in",
                "research and development strateg", "sector", "status and potentials", "outlook", "new lease",
                "industry", "research and development in", "production and use in",
                "new future for cassava", "situation", "global"],
}
TOPICS = list(TOPIC_WORDS)

COUNTRY_WORDS = {
    "vn": r"vietnam|viet nam|thai nguyen|hue\b|tuyen quang|ha tay|hoa binh|thanh hoa|mong cai|central highlands",
    "th": r"thailand|thai\b(?! nguyen)|rayong|khon kaen|khut dook",
    "cn": r"china|chinese|hainan|guangxi|yunnan|nanning",
    "in": r"india|kerala|trivandrum",
    "id": r"indonesia|malang|java\b",
    "ph": r"philippines",
    "my": r"malaysia",
    "kh": r"cambodia",
    "la": r"\blao\b|laos|vientiane",
    "mm": r"myanmar",
    "tl": r"timor",
    "latam": r"latin america|colombia|brazil|clayuca",
    "africa": r"africa|nigeria|great lakes",
    "asia": r"\basia\b|asian",
}
COUNTRY_OF_PLACE = {"Thailand": "th", "Vietnam": "vn", "China": "cn", "India": "in", "Indonesia": "id",
                    "Laos": "la", "Cambodia": "kh"}

SPANISH = re.compile(r"\b(de la|del|los|las|yuca|cultivos|calidad|conservaci[oó]n|vectores|variabilidad|gen[eé]tica|sapo|tres)\b", re.I)
DOC_EXTENSIONS = re.compile(r"\.(pdf|docx?)$", re.I)


def folder_items(folder_id):
    """Return [(name, folder_id or None, file_id or None)] for one public folder."""
    url = f"https://drive.google.com/embeddedfolderview?id={folder_id}"
    with urllib.request.urlopen(url, timeout=30) as response:
        page = response.read().decode("utf-8", "replace")
    items = []
    for href, name in re.findall(r'<a href="([^"]+)"[^>]*>.*?flip-entry-title">(.*?)</div>', page, re.S):
        name = html.unescape(name).strip()
        folder = re.search(r"/folders/([\w-]+)", href)
        file = re.search(r"/file/d/([\w-]+)", href)
        items.append((name, folder.group(1) if folder else None, file.group(1) if file else None))
    return items


def clean(text):
    """Tidy a file name. Dots and unreadable characters mark a cut title: an ellipsis."""
    text = re.sub(r"\s+", " ", text.replace("_", " "))
    text = re.sub(r"\ufffd\ufffd([^\ufffd]+)\ufffd\ufffd", r'"\1"', text)  # ""Seed"" in quotes
    text = re.sub(r"(?<=s)\ufffd(?= )", "'", text)  # Farmers' perceptions
    text = text.replace("\ufffd", "…")
    text = re.sub(r"\.{2,}", "…", text)
    text = re.sub(r"…(\s*…)+", "…", text)
    for pattern, fix in WORD_FIXES:
        text = re.sub(pattern, fix, text)
    return text.strip(" -").rstrip(".").strip()


def parse_item(name, kind, author_only=False):
    """Split a file name into number, title, authors, year and part."""
    stem = DOC_EXTENSIONS.sub("", name).strip()
    item = {"number": None, "title": None, "authors": None, "year": None, "part": "main"}

    if kind == "handbook":
        photos = re.match(r"Color photos Chapter (\d+)\s+(.*)", stem, re.I)
        chapter = re.match(r"Chapter (\d+)\s+(.*)", stem, re.I)
        if photos:
            item.update(number=int(photos.group(1)), part="photos", title=clean(photos.group(2)))
            return item
        if chapter:
            item.update(number=int(chapter.group(1)), title=clean(chapter.group(2)))
            return item
        stem = re.sub(r"^\d+\.\s*", "", stem)

    numbered = re.match(r"^(?:No\.\s*)?(\d+)\.?\s+(.*)$", stem)
    if numbered and kind != "topic":
        item["number"] = int(numbered.group(1))
        stem = numbered.group(2)

    lowered = stem.lower()
    for pattern, label in FRONT_MATTER:
        if re.search(pattern, lowered):
            item.update(part="front", title=label)
            return item

    if name in TITLE_FIXES:
        item["title"] = TITLE_FIXES[name]
        return item

    if re.fullmatch(r"\w{1,8}~\d", stem):
        return item  # A shortened DOS name says nothing.

    if author_only:
        item["authors"] = clean(stem)
        return item

    paper = re.match(r"^(?P<authors>.+?)\.?\s+(?P<year>(?:19|20)\d\d)\.?\s*(?P<title>.+)$", stem)
    poster = re.match(r"^(?P<authors>.+?)\s*\(Poster\)\.?\s*(?P<title>.+)$", stem)
    if paper and kind == "topic":
        item.update(authors=clean(paper["authors"]), year=int(paper["year"]), title=clean(paper["title"]))
    elif poster:
        item.update(authors=clean(poster["authors"]), title=clean(poster["title"]), part="poster")
    else:
        item["title"] = clean(stem)
    return item


def collect(folder_id, path, found):
    for name, sub_folder, file_id in folder_items(folder_id):
        if sub_folder:
            collect(sub_folder, path + [name], found)
        elif file_id and DOC_EXTENSIONS.search(name):
            for folder in reversed(path):
                if folder in COLLECTIONS:
                    found.setdefault(folder, []).append((name, file_id))
                    break


def topics_of(title, section="", base=None):
    """Up to two topics, from the section heading (weighted) and the title."""
    title, section = f" {title.lower()} ", f" {(section or '').lower()} "
    scores = {}
    for topic, words in TOPIC_WORDS.items():
        score = sum(2 for w in words if w in section) + sum(1 for w in words if w in title)
        if topic == base:
            score += 3
        if score:
            scores[topic] = score
    ranked = sorted(scores, key=lambda t: (-scores[t], TOPICS.index(t)))
    if not ranked:
        return [base] if base else []
    chosen = ranked[:1]
    if len(ranked) > 1 and scores[ranked[1]] * 2 >= scores[ranked[0]]:
        chosen.append(ranked[1])
    return chosen


def countries_of(*texts):
    text = " ".join(t for t in texts if t).lower()
    return [code for code, pattern in COUNTRY_WORDS.items() if re.search(pattern, text)]


def language_of(text):
    return "es" if text and len(SPANISH.findall(text)) >= 1 else "en"


def contents_entries(front, folder):
    """Entries of the publication's own table of contents, or [] if unreadable."""
    file_id = front.get("contents")
    if not file_id or folder not in FROM_CONTENTS and not folder.startswith("4. Cassava Handbook"):
        return None
    try:
        return document_toc.pdf_text(file_id)
    except OSError as error:
        print(f"contents not read for {folder}: {error}", file=sys.stderr)
        return None


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:60]


def build_collection(folder, files):
    """One publication with parts: proceedings, the handbook or a fact-sheet series."""
    kind, year, place_vi, place_en, title_vi, title_en = COLLECTIONS[folder]
    items = []
    for name, file_id in files:
        item = parse_item(name, kind, folder in AUTHOR_ONLY)
        item["id"] = file_id
        items.append(item)

    front = {i["title"]: i["id"] for i in items if i["part"] == "front" and i["title"]}
    main = [i for i in items if i["part"] in ("main", "poster")]
    main = [i for i in main if i["title"] or i["authors"]]  # Drop files named like PROC~1.
    main.sort(key=lambda i: (i["number"] if i["number"] is not None else 999, i["title"] or i["authors"] or ""))
    photos = {i["number"]: i["id"] for i in items if i["part"] == "photos"}

    text = contents_entries(front, folder)
    if kind == "handbook" and text:
        chapters = document_toc.handbook_chapters(text)
        for item in main:
            found = chapters.get(item["number"])
            if found:
                item.update(title=found["title"], authors=found["authors"])
    elif text:
        entries = document_toc.parse_entries(text)
        names = [i["authors"] or i["title"] or "" for i in main]
        for item, entry in zip(main, document_toc.match_papers(entries, names)):
            if entry:
                item.update(title=entry["title"], authors=entry["authors"] or item["authors"], section=entry["section"])

    place_country = COUNTRY_OF_PLACE.get(place_en.split(", ")[-1]) if place_en else None
    parts = []
    for item in main:
        title = item["title"] or ""
        section = item.get("section") or ""
        countries = countries_of(title, section)
        if kind == "factsheets" and place_country:
            countries = [place_country]
        part = {
            "id": item["id"],
            "n": item["number"],
            "title": item["title"],
            "authors": item["authors"],
            "section": section or None,
            "topics": topics_of(title, section),
            "countries": countries,
        }
        if item["part"] == "poster":
            part["poster"] = True
        if item["number"] in photos and kind == "handbook":
            part["photos"] = photos[item["number"]]
        parts.append({k: v for k, v in part.items() if v not in (None, [], "")})

    appendix = [{"id": front[label], "label": label} for label in APPENDIX_ORDER if label in front]
    single = len(parts) == 1 and not appendix
    publication = {
        "id": slug(title_en),
        "type": {"proceedings": "proceedings", "handbook": "book", "factsheets": "extension"}[kind],
        "title": {"vi": title_vi, "en": title_en},
        "year": year,
        "place": {"vi": place_vi, "en": place_en} if place_en else None,
        "featured": folder in FEATURED,
        "preface": front.get("preface"),
        "contents": front.get("contents"),
        "appendix": appendix,
    }
    if single:
        only = parts[0]
        publication["file"] = only["id"]
        text = only.get("title") or ""
        if text and not text.startswith("Proceedings"):
            publication["original"] = text
        publication["topics"] = SINGLE_TOPICS.get(folder) or topics_of(text, title_en)
        publication["countries"] = countries_of(publication.get("original"), title_en) or ["asia"]
    else:
        publication["parts"] = parts
        publication["countries"] = []
    if place_country and (kind == "factsheets" or folder.startswith("5 Vietnam")):
        publication["countries"] = [place_country] + [c for c in publication["countries"] if c != place_country]
    publication["vietnam"] = place_country == "vn"
    publication["language"] = "en"
    return publication


def build_single(folder, name, file_id):
    """One publication per file of a topic folder: an article, poster, book or report."""
    item = parse_item(name, "topic")
    if folder.startswith("14."):  # Report names carry no author and year.
        item.update(title=clean(DOC_EXTENSIONS.sub("", name)), authors=None, year=None)
    title = item["title"] or ""
    authors = item["authors"]
    year = item["year"]
    kind = "poster" if item["part"] == "poster" else "article"
    ciat = folder.startswith("14.") or title.startswith("CIAT")
    if ciat or title.startswith(("Eco-efficiency", "IFAD")):
        kind = "report"
        title = re.sub(r"^CIAT\.?\s+", "", title)
        authors = authors or ("IFAD" if title.startswith("IFAD") else "CIAT")
        title = re.sub(r"\s*--\s*", ": ", title)
        if title.startswith("IFAD"):
            title = "IFAD-EPD-SEA Survey Protocols, version 1"
        brief = re.match(r"Brief (\d+)\s+(.*)", title)
        if brief:
            kind = "extension"
            title = f"Brief {brief.group(1)}: {brief.group(2)}"
    if title.startswith("Fact sheet"):
        kind, authors = "extension", authors or "CIAT"
        title = re.sub(r"^Fact sheet\s*-\s*", "Fact sheet: ", title)
    handbook = re.match(r"Handbook of Procedures\s*-\s*(.*?)\s*-\s*((?:19|20)\d\d)$", title)
    if handbook:
        kind, authors = "book", authors or "CIAT"
        title, year = f"Handbook of Procedures: {handbook.group(1)}", int(handbook.group(2))
    found_year = re.search(r"\b(20[01]\d)\b", title)
    if year is None and found_year and kind == "report":
        year = int(found_year.group(1))
    publication = {
        "id": file_id,
        "type": "article" if kind == "poster" else kind,
        "title": title,
        "authors": authors,
        "year": year,
        "file": file_id,
        "topics": topics_of(title, "", FOLDER_TOPIC.get(folder)),
        "countries": countries_of(title),
        "language": language_of(title),
        "featured": False,
    }
    if kind == "poster":
        publication["poster"] = True
    return publication


def first_author(publication):
    words = re.findall(r"[a-z]+", (publication.get("authors") or "").lower())
    return words[0][:5] if words else ""


def deduplicate(publications):
    """Drop a file that repeats another one: same first author, year and title."""
    kept = []
    for pub in publications:
        twin = None
        for other in kept:
            if other["type"] != "article" or pub["type"] != "article" or pub.get("poster") != other.get("poster"):
                continue
            if other["year"] != pub["year"] or not first_author(pub):
                continue
            if SequenceMatcher(None, first_author(other), first_author(pub)).ratio() < 0.8:
                continue
            a, b = (re.sub(r"[^a-z ]", "", x["title"].lower()) for x in (other, pub))
            if a.startswith(b[:20]) or b.startswith(a[:20]) or SequenceMatcher(None, a, b).ratio() > 0.75:
                twin = other
                break
        if twin is None:
            kept.append(pub)
            continue
        print(f"duplicate dropped: {pub['title']} ({pub['authors']})", file=sys.stderr)
        if len(pub["title"]) > len(twin["title"]):
            twin.update(title=pub["title"], id=pub["id"], file=pub["file"])
        twin["topics"] = list(dict.fromkeys(twin["topics"] + pub["topics"]))[:2]
    return kept


def main():
    if not shutil.which("pdftotext"):
        print("pdftotext not found: paper titles stay as in the file names.", file=sys.stderr)
    found = {}
    collect(ROOT_FOLDER, [], found)
    publications = []
    singles = []
    for folder in COLLECTIONS:
        files = found.get(folder)
        if not files:
            print(f"skipped, no files: {folder}", file=sys.stderr)
            continue
        if COLLECTIONS[folder][0] == "topic":
            singles.extend(build_single(folder, name, file_id) for name, file_id in files)
        else:
            publications.append(build_collection(folder, files))
    publications.extend(deduplicate(singles))

    for pub in publications:
        if "parts" in pub:
            pub["topics"] = [t for t in TOPICS if any(t in p.get("topics", []) for p in pub["parts"])]
            pub["countries"] = list(dict.fromkeys(pub["countries"] + [c for p in pub["parts"] for c in p.get("countries", [])]))
        pub["vietnam"] = pub.get("vietnam") or "vn" in pub["countries"]
        for key in [k for k, v in pub.items() if v in (None, [], "")]:
            del pub[key]

    data = {
        "source": f"https://drive.google.com/drive/folders/{ROOT_FOLDER}",
        "updated": date.today().isoformat(),
        "publications": publications,
    }
    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    files = sum(len(p.get("parts", [])) or 1 for p in publications)
    print(f"{len(publications)} publications, {files} readable files -> {OUTPUT}")


if __name__ == "__main__":
    main()
