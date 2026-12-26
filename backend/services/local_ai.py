"""100% Offline, API-free Local AI engine for Cassava Hub.

Combines:
  1. Trained SQLite FTS5 BM25 + TF-IDF Cosine Similarity index over all website
     datasets (50+ varieties, 20 diseases, genomics references, library
     publications, and curated scientific knowledge cards).
  2. Structured intent routing for comparisons, variety rankings/filtering,
     symptom-based disease diagnosis, and multi-turn conversation follow-ups.
  3. Live lookup against local gene_cache.db (36,299 genes) and document_index.db.

Requires zero external API keys.
"""

from __future__ import annotations

import json
import math
import os
import re
import sqlite3
import unicodedata
from collections import Counter
from contextlib import closing
from pathlib import Path
from typing import Any

from rapidfuzz import fuzz

from services import chat_cache, document_search, gene_cache

BACKEND_DIR = Path(__file__).resolve().parents[1]
CORPUS_PATH = BACKEND_DIR / "data" / "knowledge_corpus.json"
DB_PATH = Path(os.getenv("LOCAL_AI_DB_PATH", "").strip() or (BACKEND_DIR / "local_ai_kb.db"))

STOPWORDS = frozenset(
    "a an and are as at be by can do does for from how i in is it of on or the to what when where which who why with "
    "about than that this these those there their was were will your you my me we our into over under also such very "
    "và của là có cho các một những được trong với khi để này đó thì hay hoặc như về từ cần nên không rất đã đang sẽ "
    "bị tại theo đến các bạn tôi mình giúp hỏi biết nào gì sao thế nào bao nhiêu".split()
)

SYNONYM_GROUPS = [
    ("cmd", "slcmv", "kham la", "mosaic", "cassava mosaic", "bo phan trang", "whitefly", "bemisia"),
    ("cwbd", "choi rong", "witches broom", "ceratobasidium", "theobromae", "phytoplasma"),
    ("cbb", "bac la", "chay la", "bacterial blight", "xanthomonas"),
    ("cbsd", "soc nau", "brown streak", "cbsv"),
    ("thoi cu", "root rot", "phytophthora", "fusarium"),
    ("rep sap", "mealybug", "phenacoccus"),
    ("nhen do", "red mite", "tetranychus", "mononychellus"),
    ("tinh bot", "starch", "amylose", "gbss1", "megbss1", "waxy"),
    ("nang suat", "yield", "tan/ha", "tons/ha", "fresh root"),
    ("khang benh", "resistant", "resistance", "tolerance", "chong chiu"),
    ("doc to", "hcn", "cyanide", "cyanogenic", "linamarin", "cyp79d1", "cyp79d2"),
    ("gen", "gene", "genome", "he gen", "nhiem sac the", "chromosome", "locus", "fasta", "cds"),
    ("duong", "sugar", "sweet", "mesweet", "transporter"),
    ("san", "cassava", "manihot", "esculenta", "khoai mi"),
    ("giong", "variety", "varieties", "cultivar"),
    ("benh", "disease", "pathogen", "pest", "sau benh"),
    ("moi", "primer", "pcr", "blast", "alignment", "trinh tu", "sequence"),
]

_FOLLOWUP_HINTS = re.compile(
    r"^(con |vay |the |no |giong nay|benh nay|phong tru|dieu tri|tri benh|nang suat|tinh bot|"
    r"trieu chung|nguyen nhan|nguon goc|what about|how to|management|symptoms|yield|starch|treatment)",
    re.IGNORECASE,
)

_COMPARE_PATTERN = re.compile(r"\b(so sanh|khac nhau|khac gi|compare|comparison|versus|vs\.?)\b", re.IGNORECASE)
_GENE_CODE_PATTERN = re.compile(
    r"\b(loc\d{6,}|manes\.\w+|me[a-z]{2,}\d*\w*|gbss1|cmd2|cyp79d[12]|sweet\d*\w*|\d{8,10})\b",
    re.IGNORECASE,
)
_GENE_TOPIC_PATTERN = re.compile(
    r"\b(gen|gene|genes|he gen|genome|nhiem sac the|chromosome|locus|fasta|cds|protein|enzyme|"
    r"synthase|transporter|blast|primer|pcr|crispr|am560|gcf_001659605)\b",
    re.IGNORECASE,
)
_VARIETY_RANK_PATTERN = re.compile(
    r"\b(giong(\s+san)?\s*(nao|tot|cao|khang|nhieu|an tuoi|ngon)|"
    r"(top|nhung|cac|danh sach|goi y|de xuat)\s+giong|"
    r"(best|top|which|recommend)\w*\s+(cassava\s+)?variet)",
    re.IGNORECASE,
)
_HOWTO_AGRONOMY_PATTERN = re.compile(
    r"\b(cach trong|ky thuat trong|thoi vu|mat do|khoang cach|bon phan|phan bon|npk|"
    r"xoi mon|dat doc|trong xen|bao quan|sau thu hoach|chi xanh|ppd|nuoi cay mo|hom giong|"
    r"how to plant|fertiliz|spacing|post-?harvest|soil erosion|meristem)\b",
    re.IGNORECASE,
)

def _detect_aspect(plain_q: str) -> str | None:
    if any(k in plain_q for k in ("phong tru", "chua", "tri benh", "xu ly", "khac phuc", "thuoc", "management", "control", "treat")):
        return "management"
    if any(k in plain_q for k in ("trieu chung", "bieu hien", "dau hieu", "nhan biet", "symptom", "sign")):
        return "symptoms"
    if any(k in plain_q for k in ("nguyen nhan", "tac nhan", "do dau", "vi khuan", "virus", "nam gi", "pathogen", "cause")):
        return "cause"
    if any(k in plain_q for k in ("lay lan", "lay qua", "truyen benh", "moi gioi", "dich te", "spread", "vector", "transmit")):
        return "spread"
    if any(k in plain_q for k in ("nang suat", "tan/ha", "san luong", "yield")):
        return "yield"
    if any(k in plain_q for k in ("tinh bot", "chat kho", "starch", "amylose")):
        return "starch"
    if any(k in plain_q for k in ("khang benh", "chong chiu", "man cam", "khang kham", "resistant", "resistance")):
        return "resistance"
    if any(k in plain_q for k in ("nguon goc", "lai tao", "nam nao", "origin", "breeder")):
        return "origin"
    if any(k in plain_q for k in ("an tuoi", "luoc", "an duoc khong", "doc khong", "hcn", "edible", "eat", "boil")):
        return "edible"
    return None
_GREETING_PATTERN = re.compile(
    r"^(xin chao|chao|hello|hi|hey|alo|ban la ai|who are you|help|huong dan)\b",
    re.IGNORECASE,
)


def strip_accents(text: str) -> str:
    text = unicodedata.normalize("NFD", text or "")
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return text.replace("đ", "d").replace("Đ", "D")


def _compact_code(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", strip_accents(text).lower())


def _tokenize(text: str) -> list[str]:
    plain = strip_accents(text).lower()
    raw = re.findall(r"[a-z0-9]+(?:[-_.][a-z0-9]+)*", plain)
    tokens = []
    for tok in raw:
        if len(tok) <= 1 or tok in STOPWORDS:
            continue
        tokens.append(tok)
        if any(sep in tok for sep in ("-", "_", ".")):
            for part in re.split(r"[-_.]", tok):
                if len(part) > 1 and part not in STOPWORDS:
                    tokens.append(part)
    bigrams = [f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1)]
    return tokens + bigrams


def _expand_synonyms(text: str) -> str:
    plain = strip_accents(text).lower()
    extras = []
    for group in SYNONYM_GROUPS:
        if any(term in plain for term in group):
            extras.extend(group)
    return " ".join(extras)


class LocalCassavaAI:
    """In-memory accelerated retriever & response synthesizer backed by local_ai_kb.db."""

    def __init__(self, db_path: Path = DB_PATH, corpus_path: Path = CORPUS_PATH) -> None:
        self.db_path = db_path
        self.corpus_path = corpus_path
        self._loaded = False
        self._idf: dict[str, float] = {}
        self._docs: dict[str, dict[str, Any]] = {}
        self._varieties: list[dict[str, Any]] = []
        self._diseases: list[dict[str, Any]] = []
        self._stats: dict[str, int] = {}

    def _ensure_db(self) -> None:
        if self.db_path.exists():
            return
        if not self.corpus_path.exists():
            return
        # Auto-train SQLite FTS5 + TF-IDF index on first startup from committed corpus JSON
        from scripts.train_local_ai import train_database

        corpus = json.loads(self.corpus_path.read_text(encoding="utf-8"))
        train_database(corpus, self.db_path)

    def load(self, force: bool = False) -> None:
        if self._loaded and not force:
            return
        self._ensure_db()
        if not self.db_path.exists():
            self._loaded = True
            return

        with closing(sqlite3.connect(str(self.db_path))) as conn:
            conn.row_factory = sqlite3.Row
            self._idf = {row["term"]: float(row["idf"]) for row in conn.execute("SELECT term, idf FROM tfidf_idf")}
            self._stats = {row["key"]: int(row["value"]) for row in conn.execute("SELECT key, value FROM meta")}
            docs: dict[str, dict[str, Any]] = {}
            varieties: list[dict[str, Any]] = []
            diseases: list[dict[str, Any]] = []
            for row in conn.execute(
                "SELECT doc_id, kind, entity_id, title_vi, title_en, payload_json, tfidf_json FROM kb_docs"
            ):
                payload = json.loads(row["payload_json"])
                vec = json.loads(row["tfidf_json"])
                entry = {
                    "doc_id": row["doc_id"],
                    "kind": row["kind"],
                    "entity_id": row["entity_id"],
                    "title_vi": row["title_vi"],
                    "title_en": row["title_en"],
                    "payload": payload,
                    "vec": vec,
                }
                docs[row["doc_id"]] = entry
                if row["kind"] == "variety":
                    varieties.append(payload)
                elif row["kind"] == "disease":
                    diseases.append(payload)
            self._docs = docs
            self._varieties = varieties
            self._diseases = diseases
        self._loaded = True

    def stats(self) -> dict[str, Any]:
        self.load()
        return {
            "engine": "cassava_hub_local_ai",
            "api_free": True,
            "ready": bool(self._docs),
            **self._stats,
        }

    # --- Entity Matching ---
    def _match_varieties(self, query: str) -> list[dict[str, Any]]:
        plain = strip_accents(query).lower()
        compact_q = _compact_code(query)
        matched = []
        seen_ids = set()
        for v in self._varieties:
            raw_name = strip_accents(v["name"]).lower()
            short_name = raw_name.split("(")[0].strip()
            code_compact = _compact_code(short_name)
            if len(code_compact) < 2:
                continue
            # Require word-boundary match for short 2-char names like "BK"
            if len(code_compact) <= 2:
                if re.search(rf"\b{re.escape(short_name)}\b", plain):
                    matched.append(v)
                    seen_ids.add(v["id"])
                continue
            if (
                re.search(rf"\b{re.escape(short_name)}\b", plain)
                or re.search(rf"\b{re.escape(code_compact)}\b", plain)
                or (len(code_compact) >= 3 and code_compact in compact_q and re.search(r"\d", code_compact))
            ):
                if v["id"] not in seen_ids:
                    matched.append(v)
                    seen_ids.add(v["id"])
        return matched

    def _match_diseases(self, query: str) -> list[dict[str, Any]]:
        plain = strip_accents(query).lower()
        alias_map = {
            1: ["kham la", "cmd", "slcmv", "mosaic"],
            2: ["soc nau", "cbsd", "brown streak", "cbsv"],
            3: ["choi rong", "cwbd", "witches broom", "ceratobasidium"],
            4: ["bac la", "chay la vi khuan", "cbb", "bacterial blight", "xanthomonas"],
            5: ["dom nau", "brown leaf spot", "cercospora"],
            6: ["dom trang", "white leaf spot"],
            7: ["than thu", "anthracnose", "colletotrichum"],
            8: ["thoi cu", "root rot", "phytophthora", "fusarium"],
            12: ["rep sap", "mealybug", "phenacoccus"],
            13: ["nhen do", "red mite", "tetranychus"],
            14: ["bo phan trang", "whitefly", "bemisia"],
            15: ["bo tri", "thrips"],
        }
        matched = []
        seen = set()
        for d in self._diseases:
            name_vi = strip_accents(d["name_vi"]).lower()
            name_en = strip_accents(d["name_en"]).lower()
            sci = strip_accents(d["scientific_name"]).lower()
            base_vi = name_vi.split("(")[0].strip()
            aliases = alias_map.get(d["id"], [])
            hit = (
                (len(base_vi) >= 4 and base_vi in plain)
                or (len(name_en) >= 4 and name_en in plain)
                or (len(sci) >= 5 and sci in plain)
                or any(re.search(rf"\b{re.escape(a)}\b", plain) for a in aliases)
            )
            if hit and d["id"] not in seen:
                matched.append(d)
                seen.add(d["id"])
        if matched:
            return matched

        # Symptom-based diagnostic scoring for informal farmer/researcher descriptions
        symptom_rules = [
            (1, ["xoan", "kham", "dom vang", "bien dang", "lun coi", "la nho vang", "con trang bay"]),
            (2, ["soc nau", "loi cu nau", "hoai tu cu", "vet nau than"]),
            (3, ["choi rong", "moc cum", "nhu choi", "long ngan", "nhieu choi nach", "khong tao cu"]),
            (4, ["ung nuoc", "giot dau", "nhua vang", "chet nguoc", "heo ru ngon", "chay kho la"]),
            (5, ["dom nau", "dom tron nau", "la gia rung"]),
            (7, ["than thu", "loet than", "thoi ngon"]),
            (8, ["thoi cu", "mem nhun", "mui chua", "mui hoi", "ngap ung"]),
            (12, ["rep sap", "bot trang", "xoan ngon", "bui trang"]),
            (13, ["nhen do", "to nhen", "cham vang li ti"]),
            (14, ["bo phan", "con trang nho", "mat duoi la"]),
        ]
        scored_symptoms = []
        for did, cues in symptom_rules:
            hits = sum(1 for cue in cues if cue in plain)
            if hits >= 2 or (hits == 1 and any(w in plain for w in ("trieu chung", "bi benh", "la bi", "cu bi", "cay bi", "symptom"))):
                scored_symptoms.append((hits, did))
        if scored_symptoms:
            scored_symptoms.sort(reverse=True)
            best_id = scored_symptoms[0][1]
            for d in self._diseases:
                if d["id"] == best_id:
                    return [d]
        return matched

    def _fuzzy_variety_match(self, query: str) -> dict[str, Any] | None:
        """Catch minor typos in variety names (e.g., 'KM940' or 'Rayong9')."""
        plain = strip_accents(query).lower()
        if not any(w in plain for w in ("giong", "km", "hn", "rayong", "ku", "hls", "bk", "variety")):
            return None
        best_score, best_v = 0.0, None
        for v in self._varieties:
            name = strip_accents(v["name"].split("(")[0]).lower().strip()
            if len(name) < 3:
                continue
            score = fuzz.partial_ratio(name, plain)
            if score > best_score and score >= 88:
                best_score, best_v = score, v
        return best_v

    # --- Hybrid BM25 + TF-IDF Cosine Retrieval ---
    def retrieve(self, query: str, limit: int = 5) -> list[tuple[float, dict[str, Any]]]:
        self.load()
        if not self._docs:
            return []

        expanded = f"{query} {_expand_synonyms(query)}"
        q_tokens = _tokenize(expanded)
        if not q_tokens:
            return []

        # 1. TF-IDF query vector
        tf = Counter(q_tokens)
        q_vec: dict[str, float] = {}
        norm_sq = 0.0
        for term, count in tf.items():
            idf_val = self._idf.get(term)
            if idf_val is None:
                continue
            w = (1.0 + math.log(count)) * idf_val
            q_vec[term] = w
            norm_sq += w * w
        q_norm = math.sqrt(norm_sq) or 1.0
        for term in q_vec:
            q_vec[term] /= q_norm

        tfidf_scores: dict[str, float] = {}
        for doc_id, entry in self._docs.items():
            d_vec = entry["vec"]
            score = 0.0
            for term, q_w in q_vec.items():
                d_w = d_vec.get(term)
                if d_w:
                    score += q_w * d_w
            if score > 0:
                tfidf_scores[doc_id] = score

        # 2. SQLite FTS5 BM25 scores
        bm25_scores: dict[str, float] = {}
        fts_words = []
        for w in re.findall(r"[a-z0-9]+", strip_accents(expanded).lower()):
            if len(w) > 1 and w not in STOPWORDS and w not in fts_words:
                fts_words.append(w)
        if fts_words and self.db_path.exists():
            expr = " OR ".join(f'"{w}"' for w in fts_words[:20])
            try:
                with closing(sqlite3.connect(str(self.db_path))) as conn:
                    rows = conn.execute(
                        "SELECT doc_id, bm25(kb_fts, 3.0, 1.0) AS rank "
                        "FROM kb_fts WHERE kb_fts MATCH ? ORDER BY rank LIMIT ?",
                        (expr, limit * 5),
                    ).fetchall()
                for doc_id, rank in rows:
                    # FTS5 bm25() is negative (more negative = better match)
                    bm25_scores[doc_id] = 1.0 / (1.0 + math.exp(rank * 0.25))
            except sqlite3.OperationalError:
                pass

        # 3. Fuse TF-IDF cosine (0.65) + BM25 (0.35)
        all_ids = set(tfidf_scores) | set(bm25_scores)
        ranked = []
        for doc_id in all_ids:
            score = 0.65 * tfidf_scores.get(doc_id, 0.0) + 0.35 * bm25_scores.get(doc_id, 0.0)
            entry = self._docs.get(doc_id)
            if entry and score >= 0.12:
                # Slight boost for curated/variety/disease cards over raw publication titles
                if entry["kind"] in ("variety", "disease", "curated"):
                    score *= 1.15
                ranked.append((score, entry))
        ranked.sort(key=lambda item: item[0], reverse=True)
        return ranked[:limit]

    # --- Formatters ---
    def _format_variety(self, v: dict[str, Any], is_vi: bool, aspect: str | None = None) -> str:
        chars_plain = strip_accents(v["characteristics_vi"]).lower()
        proactive_note = ""
        if "man cam" in chars_plain and ("kham" in chars_plain or "cmd" in chars_plain):
            proactive_note = (
                "\n\n> **Lưu ý chủ động:** Giống này mẫn cảm với bệnh Khảm lá (CMD). "
                "Nếu khu vực bạn đang có dịch CMD, nên dùng hom sạch bệnh hoặc cân nhắc giống kháng **HN 1, HN 3, HN 5, KM 505**."
                if is_vi
                else "\n\n> **Proactive note:** This variety is susceptible to CMD. "
                "In CMD-endemic regions, use clean stakes or resistant alternatives (**HN 1, HN 3, HN 5, KM 505**)."
            )

        # Focused direct answer when the user asks about a specific trait
        if aspect and is_vi:
            if aspect == "yield":
                return (
                    f"**Trọng tâm:** Giống **{v['name']}** cho năng suất củ tươi **`{v['yield_str']}` tấn/ha** "
                    f"(hàm lượng tinh bột `{v['starch_str']}%`).\n\n"
                    f"- **Nguồn gốc:** {v['origin_vi']} ({v['year']})\n"
                    f"- **Tóm tắt nông học:** {v['characteristics_vi'].splitlines()[0]}{proactive_note}"
                )
            if aspect == "starch":
                return (
                    f"**Trọng tâm:** Giống **{v['name']}** có hàm lượng tinh bột **`{v['starch_str']}%`** "
                    f"(năng suất củ tươi `{v['yield_str']}` tấn/ha).\n\n"
                    f"- **Tóm tắt:** {v['characteristics_vi'].splitlines()[0]}{proactive_note}"
                )
            if aspect == "origin":
                return (
                    f"**Trọng tâm:** Giống **{v['name']}** có nguồn gốc từ **{v['origin_vi']}**, "
                    f"do **{v['creator_vi']}** chọn tạo/công nhận năm **{v['year']}**.\n\n"
                    f"- **Năng suất:** `{v['yield_str']}` tấn/ha · **Tinh bột:** `{v['starch_str']}%`."
                )
            if aspect == "edible":
                edible_warn = (
                    "⚠️ **Cảnh báo an toàn:** Không bao giờ ăn sắn sống. Với các giống công nghiệp/HCN cao, chỉ dùng chế biến tinh bột; "
                    "ngay cả giống ăn tươi cũng phải gọt sạch vỏ, ngâm và luộc chín kỹ mở vung."
                )
                return (
                    f"**Trọng tâm về khả năng ăn tươi / chế biến của {v['name']}:**\n\n"
                    f"{v['characteristics_vi']}\n\n{edible_warn}"
                )
            if aspect == "resistance":
                return (
                    f"**Trọng tâm về khả năng chống chịu sâu bệnh của {v['name']}:**\n\n"
                    f"{v['characteristics_vi']}{proactive_note}"
                )
        elif aspect and not is_vi:
            if aspect == "yield":
                return (
                    f"**Direct answer:** **{v['name_en']}** yields **`{v['yield_str']}` tons/ha** of fresh roots "
                    f"(starch content `{v['starch_str']}%`).\n\n"
                    f"- **Summary:** {v['characteristics_en'].splitlines()[0]}{proactive_note}"
                )
            if aspect == "starch":
                return (
                    f"**Direct answer:** **{v['name_en']}** has a starch content of **`{v['starch_str']}%`** "
                    f"(fresh root yield `{v['yield_str']}` tons/ha).{proactive_note}"
                )
            if aspect == "origin":
                return (
                    f"**Direct answer:** **{v['name_en']}** originates from **{v['origin_en']}** "
                    f"({v['creator_en']}, {v['year']})."
                )

        if is_vi:
            return (
                f"### Giống sắn **{v['name']}**\n\n"
                f"- **Nguồn gốc:** {v['origin_vi']}\n"
                f"- **Đơn vị chọn tạo:** {v['creator_vi']} ({v['year']})\n"
                f"- **Năng suất củ tươi:** `{v['yield_str']}` tấn/ha\n"
                f"- **Hàm lượng tinh bột:** `{v['starch_str']}%`\n\n"
                f"**Đặc điểm nổi bật:**\n{v['characteristics_vi']}{proactive_note}\n\n"
                f"*Xem đầy đủ thông số và so sánh trực quan tại mục **Giống cây** (`/giong-cay`).*"
            )
        return (
            f"### Cassava Variety **{v['name_en']}**\n\n"
            f"- **Origin:** {v['origin_en']}\n"
            f"- **Breeder / Release:** {v['creator_en']} ({v['year']})\n"
            f"- **Fresh root yield:** `{v['yield_str']}` tons/ha\n"
            f"- **Starch content:** `{v['starch_str']}%`\n\n"
            f"**Key traits:**\n{v['characteristics_en']}{proactive_note}\n\n"
            f"*Explore full agronomic traits and comparisons in **Varieties** (`/giong-cay`).*"
        )

    def _format_gene_family(self, fam: dict[str, Any], is_vi: bool) -> str:
        samples = fam.get("samples", [])
        if is_vi:
            lines = [
                f"### {fam['title_vi']}\n",
                f"- **Số lượng gen trong CSDL *Manihot esculenta v8*:** **`{fam['count']:,}` gen**.\n",
                "**Một số gen tiêu biểu (có thể tra cứu trực tiếp tại `/tra-cuu-gen`):**",
            ]
            for s in samples[:5]:
                lines.append(f"- **`{s['name']}`** (GeneID: `{s['uid']}`, NST: `{s['chromosome'] or 'N/A'}`): {s['description']}")
            return "\n".join(lines)
        lines = [
            f"### {fam['title_en']}\n",
            f"- **Indexed loci in *Manihot esculenta v8*:** **`{fam['count']:,}` genes**.\n",
            "**Representative genes (searchable in `/tra-cuu-gen`):**",
        ]
        for s in samples[:5]:
            lines.append(f"- **`{s['name']}`** (GeneID: `{s['uid']}`, Chr: `{s['chromosome'] or 'N/A'}`): {s['description']}")
        return "\n".join(lines)

    def _suggestions_for(self, topic: str, is_vi: bool, entity: str = "") -> list[str]:
        if topic == "variety":
            name = entity or "KM 94"
            peer = "HN 5" if "hn" not in name.lower() else "KM 94"
            return (
                [
                    f"So sánh {name} và {peer}",
                    "Giống sắn nào kháng bệnh khảm lá tốt nhất?",
                    "Quy trình bón phân N-P-K tăng tinh bột sắn",
                ]
                if is_vi
                else [
                    f"Compare {name} and {peer}",
                    "Which cassava varieties resist CMD?",
                    "Balanced N-P-K fertilization for high starch",
                ]
            )
        if topic == "disease":
            return (
                [
                    "Giống sắn nào kháng bệnh khảm lá (CMD)?",
                    "Quy trình chọn hom giống sạch bệnh & IPM",
                    "Locus kháng bệnh CMD2 (MePOLD1) nằm ở đâu?",
                ]
                if is_vi
                else [
                    "Which varieties resist Cassava Mosaic Disease?",
                    "Clean seed systems and IPM guidelines",
                    "Where is the CMD2 (MePOLD1) resistance locus?",
                ]
            )
        if topic == "gene":
            return (
                [
                    "Hệ gen tham chiếu Manihot esculenta v8 có bao nhiêu NST?",
                    "Gen MeGBSS1 và chỉnh sửa sắn nếp CRISPR",
                    "Hướng dẫn chạy Local BLAST và thiết kế mồi PCR",
                ]
                if is_vi
                else [
                    "Manihot esculenta v8 reference genome overview",
                    "MeGBSS1 and waxy cassava CRISPR editing",
                    "How to use Local BLAST and PCR Primer Design",
                ]
            )
        if topic == "agronomy":
            return (
                [
                    "Top giống sắn năng suất cao nhất hiện nay",
                    "Cách xử lý hiện tượng chỉ xanh sau thu hoạch (PPD)",
                    "Chọn giống sắn phù hợp từng vùng ở Việt Nam",
                ]
                if is_vi
                else [
                    "Top high-yield cassava varieties",
                    "How to reduce Post-harvest Physiological Deterioration (PPD)",
                    "Regional cassava variety recommendations in Vietnam",
                ]
            )
        return (
            [
                "So sánh KM 94 và HN 5",
                "Triệu chứng và phòng trừ bệnh chổi rồng",
                "Gen MeGBSS1 có chức năng gì?",
            ]
            if is_vi
            else [
                "Compare KM 94 and HN 5",
                "Cassava Witches' Broom symptoms & management",
                "What is the function of MeGBSS1?",
            ]
        )

    def _format_variety_comparison(self, items: list[dict[str, Any]], is_vi: bool) -> str:
        items = items[:4]
        if is_vi:
            lines = ["### So sánh các giống sắn\n"]
            lines.append("| Tiêu chí | " + " | ".join(f"**{v['name']}**" for v in items) + " |")
            lines.append("|---|" + "|".join("---" for _ in items) + "|")
            lines.append("| **Năm công nhận** | " + " | ".join(v["year"] or "N/A" for v in items) + " |")
            lines.append("| **Năng suất (tấn/ha)** | " + " | ".join(f"`{v['yield_str']}`" for v in items) + " |")
            lines.append("| **Hàm lượng tinh bột (%)** | " + " | ".join(f"`{v['starch_str']}%`" for v in items) + " |")
            lines.append("| **Nguồn gốc** | " + " | ".join(v["origin_vi"][:90] for v in items) + " |")
            lines.append("\n**Tóm tắt nhanh:**")
            for v in items:
                first_line = v["characteristics_vi"].split("\n")[0]
                lines.append(f"- **{v['name']}:** {first_line}")
            return "\n".join(lines)

        lines = ["### Cassava Variety Comparison\n"]
        lines.append("| Trait | " + " | ".join(f"**{v['name_en']}**" for v in items) + " |")
        lines.append("|---|" + "|".join("---" for _ in items) + "|")
        lines.append("| **Release year** | " + " | ".join(v["year"] or "N/A" for v in items) + " |")
        lines.append("| **Fresh yield (t/ha)** | " + " | ".join(f"`{v['yield_str']}`" for v in items) + " |")
        lines.append("| **Starch (%)** | " + " | ".join(f"`{v['starch_str']}%`" for v in items) + " |")
        lines.append("| **Origin** | " + " | ".join(v["origin_en"][:90] for v in items) + " |")
        lines.append("\n**Summary:**")
        for v in items:
            first_line = v["characteristics_en"].split("\n")[0]
            lines.append(f"- **{v['name_en']}:** {first_line}")
        return "\n".join(lines)

    def _format_variety_ranking(self, query: str, is_vi: bool) -> str | None:
        plain = strip_accents(query).lower()
        candidates = list(self._varieties)
        if not candidates:
            return None

        title_vi, title_en = "Các giống sắn tiêu biểu tại Cassava Hub", "Recommended Cassava Varieties"
        if any(k in plain for k in ("kham", "cmd", "slcmv", "mosaic")):
            candidates = [
                v for v in candidates
                if any(
                    term in strip_accents(v["characteristics_vi"]).lower()
                    for term in ("khang benh kham", "khang cmd", "chong chiu", "khang (chong chiu)", "khang cao", "khang manh", "khang rat tot")
                )
                and "man cam voi benh kham" not in strip_accents(v["characteristics_vi"]).lower()
            ]
            candidates.sort(key=lambda v: (v["yield_max"], v["starch_max"]), reverse=True)
            title_vi = "Các giống sắn kháng / chống chịu bệnh Khảm lá (CMD)"
            title_en = "Cassava Varieties Resistant / Tolerant to CMD"
        elif any(k in plain for k in ("tinh bot", "starch")):
            candidates.sort(key=lambda v: (v["starch_max"], v["yield_max"]), reverse=True)
            title_vi = "Top giống sắn có hàm lượng tinh bột cao nhất"
            title_en = "Top High-Starch Cassava Varieties"
        elif any(k in plain for k in ("nang suat", "yield")):
            candidates.sort(key=lambda v: (v["yield_max"], v["starch_max"]), reverse=True)
            title_vi = "Top giống sắn có năng suất củ tươi cao nhất"
            title_en = "Top High-Yield Cassava Varieties"
        elif any(k in plain for k in ("an tuoi", "it hcn", "ngot", "sweet", "fresh")):
            candidates = [
                v for v in candidates
                if any(k in strip_accents(v["characteristics_vi"]).lower() for k in ("an tuoi", "luoc", "ngot", "hcn thap"))
                and "khong dung de luoc an" not in strip_accents(v["characteristics_vi"]).lower()
            ]
            title_vi = "Các giống sắn phù hợp ăn tươi (HCN thấp — vẫn cần luộc chín kỹ)"
            title_en = "Fresh-Consumption Cassava Varieties (Low HCN — always cook thoroughly)"
        else:
            candidates.sort(key=lambda v: (v["yield_max"], v["starch_max"]), reverse=True)

        top = candidates[:6]
        if not top:
            return None

        if is_vi:
            lines = [f"### {title_vi}\n"]
            lines.append("| Giống sắn | Năng suất (tấn/ha) | Tinh bột (%) | Năm |")
            lines.append("|---|---:|---:|---:|")
            for v in top:
                lines.append(f"| **{v['name']}** | `{v['yield_str']}` | `{v['starch_str']}%` | {v['year']} |")
            lines.append("\n*Bạn có thể hỏi chi tiết từng giống (ví dụ: \"so sánh KM94 và HN5\") hoặc lọc thêm tại `/giong-cay`.*")
            return "\n".join(lines)

        lines = [f"### {title_en}\n"]
        lines.append("| Variety | Yield (t/ha) | Starch (%) | Year |")
        lines.append("|---|---:|---:|---:|")
        for v in top:
            lines.append(f"| **{v['name_en']}** | `{v['yield_str']}` | `{v['starch_str']}%` | {v['year']} |")
        lines.append("\n*Ask to compare any varieties (e.g., \"compare KM94 vs HN5\") or filter all varieties at `/giong-cay`.*")
        return "\n".join(lines)

    def _format_disease(self, d: dict[str, Any], is_vi: bool, aspect: str | None = None) -> str:
        safety_vi = (
            "\n\n*Lưu ý an toàn: Chỉ dùng thuốc BVTV nằm trong danh mục cho phép trên cây sắn tại Việt Nam "
            "(tuyệt đối không dùng Benomyl, Carbendazim, Paraquat, 2,4-D).*"
        )
        safety_en = (
            "\n\n*Safety note: Only use crop protection products registered for cassava "
            "(never Benomyl, Carbendazim, Paraquat, or 2,4-D).*"
        )

        if aspect and is_vi:
            if aspect == "management":
                return (
                    f"### Cách phòng trừ **{d['name_vi']}** (*{d['scientific_name']}*)\n\n"
                    f"**Biện pháp quản lý trọng tâm (IPM):** {d['management_vi']}\n\n"
                    f"- **Tác nhân:** {d['pathogen_vi']}\n"
                    f"- **Đường lây lan cần chặn:** {d['epidemiology_vi']}{safety_vi}"
                )
            if aspect == "symptoms":
                return (
                    f"### Triệu chứng nhận diện **{d['name_vi']}** (*{d['scientific_name']}*)\n\n"
                    f"**Dấu hiệu đặc trưng:** {d['symptoms_vi']}\n\n"
                    f"- **Tác nhân:** {d['pathogen_vi']} ({d['category_vi']})\n"
                    f"- **Khuyến nghị nhanh:** {d['management_vi']}"
                )
            if aspect == "cause":
                return (
                    f"### Nguyên nhân gây **{d['name_vi']}** (*{d['scientific_name']}*)\n\n"
                    f"- **Nhóm tác nhân:** {d['category_vi']}\n"
                    f"- **Tác nhân gây hại:** {d['pathogen_vi']}\n"
                    f"- **Cách lây lan:** {d['epidemiology_vi']}"
                )
            if aspect == "spread":
                return (
                    f"### Con đường lây lan của **{d['name_vi']}** (*{d['scientific_name']}*)\n\n"
                    f"**Dịch tễ & lây truyền:** {d['epidemiology_vi']}\n\n"
                    f"- **Cách cắt nguồn lây:** {d['management_vi']}"
                )
        elif aspect and not is_vi:
            if aspect == "management":
                return (
                    f"### Managing **{d['name_en']}** (*{d['scientific_name']}*)\n\n"
                    f"**Core IPM steps:** {d['management_en']}\n\n"
                    f"- **Pathogen:** {d['pathogen_en']}{safety_en}"
                )
            if aspect == "symptoms":
                return (
                    f"### Symptoms of **{d['name_en']}** (*{d['scientific_name']}*)\n\n"
                    f"**Key signs:** {d['symptoms_en']}\n\n"
                    f"- **Pathogen:** {d['pathogen_en']} ({d['category_en']})"
                )

        if is_vi:
            return (
                f"### {d['name_vi']} (*{d['scientific_name']}*)\n\n"
                f"- **Nhóm tác nhân:** {d['category_vi']}\n"
                f"- **Tác nhân gây hại:** {d['pathogen_vi']}\n"
                f"- **Triệu chứng nhận diện:** {d['symptoms_vi']}\n"
                f"- **Dịch tễ & con đường lây lan:** {d['epidemiology_vi']}\n"
                f"- **Biện pháp quản lý & phòng trừ (IPM):** {d['management_vi']}{safety_vi}"
            )
        return (
            f"### {d['name_en']} (*{d['scientific_name']}*)\n\n"
            f"- **Category:** {d['category_en']}\n"
            f"- **Pathogen / Pest:** {d['pathogen_en']}\n"
            f"- **Symptoms:** {d['symptoms_en']}\n"
            f"- **Epidemiology:** {d['epidemiology_en']}\n"
            f"- **Integrated Management (IPM):** {d['management_en']}{safety_en}"
        )

    def _format_genes(self, query: str, gene_hits: list[dict[str, Any]], is_vi: bool) -> str:
        if is_vi:
            lines = [f"### Kết quả tra cứu gen liên quan đến **\"{query}\"** (CSDL 36.299 gen *Manihot esculenta v8*)\n"]
            for g in gene_hits:
                lines.append(
                    f"- **{g.get('name') or g.get('uid')}** (GeneID: `{g.get('uid')}`, NST: `{g.get('chromosome') or 'N/A'}`): "
                    f"{g.get('description') or 'Gen mã hóa protein trên Manihot esculenta.'}"
                )
            lines.append(
                "\n*Mở **Tra cứu Gen** (`/tra-cuu-gen`) để xem trình tự FASTA, biểu hiện mô, "
                "bản đồ IGV.js, chạy **Local BLAST** và **Thiết kế mồi PCR** cho các gen này.*"
            )
            return "\n".join(lines)

        lines = [f"### Local Gene Matches for **\"{query}\"** (36,299 indexed *Manihot esculenta v8* genes)\n"]
        for g in gene_hits:
            lines.append(
                f"- **{g.get('name') or g.get('uid')}** (GeneID: `{g.get('uid')}`, Chr: `{g.get('chromosome') or 'N/A'}`): "
                f"{g.get('description') or 'Protein-coding gene in Manihot esculenta.'}"
            )
        lines.append(
            "\n*Open **Gene Lookup** (`/tra-cuu-gen`) to inspect FASTA sequences, tissue expression, "
            "IGV.js browser, **Local BLAST**, and **PCR Primer Design**.*"
        )
        return "\n".join(lines)

    def answer_with_suggestions(
        self,
        message: str,
        language: str = "vi",
        history: list[dict[str, str]] | None = None,
        has_image: bool = False,
    ) -> tuple[str, list[dict[str, Any]], list[str], list[str]]:
        thinking: list[str] = []
        text, sources = self.answer(
            message=message,
            language=language,
            history=history,
            has_image=has_image,
            thinking=thinking,
        )
        is_vi = (language or "vi").lower().startswith("vi")
        plain = strip_accents(f"{message} {text[:240]}").lower()

        if any(k in plain for k in ("giong san", "cassava variety", "so sanh", "nang suat", "tinh bot")):
            matched_v = self._match_varieties(message or text[:120])
            entity = matched_v[0]["name"] if matched_v else ""
            return text, sources, self._suggestions_for("variety", is_vi, entity=entity), thinking
        if any(k in plain for k in ("benh", "kham la", "choi rong", "bac la", "thoi cu", "cmd", "cwbd", "cbb", "disease", "pathogen")):
            return text, sources, self._suggestions_for("disease", is_vi), thinking
        if any(k in plain for k in ("gen ", "gene", "loc110", "gbss1", "cmd2", "sweet", "cyp79", "nhiem sac the", "chromosome", "blast", "primer")):
            return text, sources, self._suggestions_for("gene", is_vi), thinking
        if any(k in plain for k in ("bon phan", "thoi vu", "ppd", "chi xanh", "vung trong", "ky thuat trong", "fertiliz", "planting")):
            return text, sources, self._suggestions_for("agronomy", is_vi), thinking
        return text, sources, self._suggestions_for("default", is_vi), thinking

    # --- Main Answer Entrypoint ---
    def answer(
        self,
        message: str,
        language: str = "vi",
        history: list[dict[str, str]] | None = None,
        has_image: bool = False,
        thinking: list[str] | None = None,
    ) -> tuple[str, list[dict[str, Any]]]:
        self.load()
        is_vi = (language or "vi").lower().startswith("vi")
        raw_query = (message or "").strip()
        trace = thinking if thinking is not None else []

        def log_step(vi_msg: str, en_msg: str) -> None:
            trace.append(vi_msg if is_vi else en_msg)

        # 0. Image-only or image-assisted visual guide
        if has_image and not raw_query:
            log_step("Nhận diện câu hỏi kèm hình ảnh → kích hoạt hướng dẫn chẩn đoán triệu chứng trực quan.",
                     "Detected image-only query → opening visual symptom diagnostic guide.")
            return self._image_guide(is_vi), []

        # 1. Resolve short conversational follow-ups using previous history turn
        effective_query = raw_query
        if history and raw_query and len(raw_query.split()) <= 8 and _FOLLOWUP_HINTS.search(strip_accents(raw_query)):
            prev_users = [m["content"] for m in history if m.get("role") == "user"]
            if prev_users:
                effective_query = f"{prev_users[-1]} {raw_query}"
                log_step(f"Gắn ngữ cảnh câu hỏi trước đó: \"{prev_users[-1][:60]}\".",
                         f"Linked prior conversation context: \"{prev_users[-1][:60]}\".")

        # 2. Exact QA cache match (fast path for curated/verified Q&A)
        if raw_query and not has_image:
            cached = chat_cache.search_qa(raw_query, language)
            if cached:
                log_step("Khớp chính xác câu hỏi trong bộ nhớ đệm tri thức đã xác thực.",
                         "Exact match found in verified QA cache.")
                return cached["answer"], []

        # 3. Greeting / Help
        if not effective_query or (len(effective_query.split()) <= 4 and _GREETING_PATTERN.search(strip_accents(effective_query))):
            log_step("Xác định lời chào / yêu cầu hướng dẫn → tổng hợp năng lực hỗ trợ.",
                     "Detected greeting / help intent → summarizing capabilities.")
            return self._welcome_message(is_vi), []

        plain_q = strip_accents(effective_query).lower()
        aspect = _detect_aspect(plain_q)
        if aspect:
            log_step(f"Xác định trọng tâm câu hỏi thuộc khía cạnh: `{aspect}`.",
                     f"Identified specific question focus aspect: `{aspect}`.")

        # 4. Comparison intent (2+ varieties)
        matched_varieties = self._match_varieties(effective_query)
        if len(matched_varieties) >= 2 and (_COMPARE_PATTERN.search(plain_q) or len(effective_query.split()) <= 10):
            names = ", ".join(v["name"] for v in matched_varieties[:4])
            log_step(f"Phát hiện yêu cầu so sánh giống sắn: {names} → lập bảng đối chiếu chỉ tiêu nông học.",
                     f"Detected variety comparison intent ({names}) → building agronomic comparison table.")
            return self._format_variety_comparison(matched_varieties, is_vi), []

        # 5. Agronomy / cultivation / fertilizer / PPD questions take precedence over variety rankings
        if _HOWTO_AGRONOMY_PATTERN.search(plain_q) and not matched_varieties:
            kb_agro = self.retrieve(effective_query, limit=3)
            for score, entry in kb_agro:
                if entry["kind"] == "curated" and score >= 0.14:
                    log_step(f"Phát hiện câu hỏi kỹ thuật canh tác/bảo quản → truy xuất chuyên đề \"{entry['title_vi']}\" (điểm khớp {score:.2f}).",
                             f"Detected agronomy/post-harvest intent → retrieved \"{entry['title_en']}\" (score {score:.2f}).")
                    return entry["payload"]["content_vi" if is_vi else "content_en"], []

        # 6. Variety ranking / recommendation intent
        if _VARIETY_RANK_PATTERN.search(plain_q) and not matched_varieties:
            ranked = self._format_variety_ranking(effective_query, is_vi)
            if ranked:
                log_step("Phát hiện yêu cầu gợi ý/xếp hạng giống → lọc và sắp xếp từ 56 giống sắn trong CSDL.",
                         "Detected variety recommendation intent → filtering and ranking 56 indexed varieties.")
                return ranked, []

        # 7. Direct gene / genomics lookup (live gene_cache.db + curated genomics)
        gene_code_match = _GENE_CODE_PATTERN.search(effective_query)
        if gene_code_match or _GENE_TOPIC_PATTERN.search(plain_q):
            log_step("Xác định câu hỏi di truyền học/gen → tra cứu song song CSDL 36.299 gen và tri thức hệ gen v8.1.",
                     "Detected genomics/gene intent → querying 36,299 indexed genes and v8.1 reference knowledge.")
            parts = []
            top_kb = self.retrieve(effective_query, limit=5)
            curated_added = False
            for score, entry in top_kb:
                if entry["kind"] == "curated" and score >= 0.14:
                    parts.append(entry["payload"]["content_vi" if is_vi else "content_en"])
                    curated_added = True
                    break
            if not curated_added and gene_code_match:
                code_l = gene_code_match.group(0).lower()
                for entry in self._docs.values():
                    if entry["kind"] == "curated" and code_l in (entry["payload"].get("keywords", "").lower()):
                        parts.append(entry["payload"]["content_vi" if is_vi else "content_en"])
                        break
            if not curated_added:
                for score, entry in top_kb:
                    if entry["kind"] == "gene_family" and score >= 0.18:
                        parts.append(self._format_gene_family(entry["payload"], is_vi))
                        break

            search_term = gene_code_match.group(0) if gene_code_match else effective_query
            gene_hits = gene_cache.search_local_genes(search_term, limit=5)
            if not gene_hits and search_term != effective_query:
                gene_hits = gene_cache.search_local_genes(effective_query, limit=5)
            if gene_hits:
                log_step(f"Tìm thấy {len(gene_hits)} bản ghi gen khớp trực tiếp trong `gene_cache.db`.",
                         f"Found {len(gene_hits)} live gene records in `gene_cache.db`.")
                parts.append(self._format_genes(search_term, gene_hits, is_vi))

            grefs = [e["payload"] for s, e in top_kb if e["kind"] == "genomics_ref" and s >= 0.20]
            if grefs:
                ref_heading = "**Tài liệu tham khảo hệ gen liên quan:**" if is_vi else "**Related genomics references:**"
                ref_lines = [ref_heading]
                for ref in grefs[:2]:
                    note = ref["note_vi" if is_vi else "note_en"]
                    ref_lines.append(f"- *{ref['title']}* ({ref['source']}): {note}")
                parts.append("\n".join(ref_lines))

            if parts:
                return "\n\n".join(parts), []

        # 8. Exact single variety or disease match (plus fuzzy fallback for minor typos)
        matched_diseases = self._match_diseases(effective_query)
        if not matched_varieties and not matched_diseases:
            fuzzy_v = self._fuzzy_variety_match(effective_query)
            if fuzzy_v:
                matched_varieties = [fuzzy_v]
        if matched_varieties and not matched_diseases:
            log_step(f"Nhận diện giống sắn **{matched_varieties[0]['name']}** → tổng hợp câu trả lời theo đúng khía cạnh được hỏi.",
                     f"Matched cassava variety **{matched_varieties[0]['name_en']}** → answering requested aspect.")
            return self._format_variety(matched_varieties[0], is_vi, aspect=aspect), []
        if matched_diseases and not matched_varieties:
            log_step(f"Nhận diện sâu bệnh **{matched_diseases[0]['name_vi']}** → trích xuất thông tin trọng tâm & kiểm tra an toàn BVTV.",
                     f"Matched disease **{matched_diseases[0]['name_en']}** → extracting focused guidance & IPM safety checks.")
            out = self._format_disease(matched_diseases[0], is_vi, aspect=aspect)
            if has_image:
                out += (
                    "\n\n*Lưu ý: Chẩn đoán dựa trên mô tả kết hợp Cẩm nang bệnh hại nội bộ (Local AI không dùng API ngoài).*"
                    if is_vi
                    else "\n\n*Note: Diagnosis combines your description with the local disease handbook (100% offline Local AI).*"
                )
            return out, []
        if matched_varieties and matched_diseases:
            log_step(f"Nhận diện cả giống **{matched_varieties[0]['name']}** và bệnh **{matched_diseases[0]['name_vi']}** → phân tích kết hợp.",
                     f"Matched both variety **{matched_varieties[0]['name_en']}** and disease **{matched_diseases[0]['name_en']}**.")
            return (
                self._format_variety(matched_varieties[0], is_vi, aspect=aspect)
                + "\n\n---\n\n"
                + self._format_disease(matched_diseases[0], is_vi, aspect=aspect)
            ), []

        # 9. Hybrid BM25 + TF-IDF Cosine Retrieval across the entire trained knowledge base
        kb_hits = self.retrieve(effective_query, limit=4)
        pdf_hits = document_search.search(effective_query, limit=3)
        if kb_hits:
            log_step(f"Truy xuất lai BM25 + TF-IDF trên 404 tài liệu → khớp cao nhất: \"{kb_hits[0][1]['title_vi']}\" (điểm {kb_hits[0][0]:.2f}).",
                     f"Hybrid BM25 + TF-IDF retrieval over 404 docs → top hit: \"{kb_hits[0][1]['title_en']}\" (score {kb_hits[0][0]:.2f}).")

        sources: list[dict[str, Any]] = []
        sections: list[str] = []

        if kb_hits:
            top_score, top_entry = kb_hits[0]
            kind = top_entry["kind"]
            payload = top_entry["payload"]
            if kind == "curated":
                sections.append(payload["content_vi" if is_vi else "content_en"])
            elif kind == "disease":
                sections.append(self._format_disease(payload, is_vi))
            elif kind == "variety":
                sections.append(self._format_variety(payload, is_vi))
            elif kind == "gene_family":
                sections.append(self._format_gene_family(payload, is_vi))
            elif kind == "chapter":
                parent = payload["pub_title_vi" if is_vi else "pub_title_en"]
                meta = ", ".join(str(x) for x in [payload.get("authors"), payload.get("year")] if x)
                if is_vi:
                    sections.append(
                        f"### Bài viết / Chương tài liệu liên quan\n\n"
                        f"- **Tiêu đề:** {payload['title']}\n"
                        f"- **Thuộc ấn phẩm:** *{parent}* ({meta or 'N/A'})\n"
                        + (f"- **Chuyên mục:** {payload['section']}\n" if payload.get("section") else "")
                        + "\n*Mở mục **Tài liệu** (`/tai-lieu`) để tìm và đọc trực tiếp ấn phẩm này.*"
                    )
                else:
                    sections.append(
                        f"### Related Library Chapter / Paper\n\n"
                        f"- **Title:** {payload['title']}\n"
                        f"- **Publication:** *{parent}* ({meta or 'N/A'})\n"
                        + (f"- **Section:** {payload['section']}\n" if payload.get("section") else "")
                        + "\n*Open **Documents** (`/tai-lieu`) to view the full publication.*"
                    )
            elif kind == "genomics_ref":
                note = payload["note_vi" if is_vi else "note_en"]
                sections.append(f"### {payload['title']}\n\n- **Nguồn:** {payload['source']}\n- **Tóm tắt:** {note}")
            elif kind == "publication":
                title = payload["title_vi" if is_vi else "title_en"]
                meta = ", ".join(str(x) for x in [payload.get("authors"), payload.get("year")] if x)
                preview = payload.get("parts_preview", "")
                if is_vi:
                    sections.append(
                        f"### Tài liệu liên quan trong Thư viện Cassava Hub\n\n"
                        f"- **{title}** ({meta or 'N/A'})\n"
                        + (f"- **Nội dung / Chương tiêu biểu:** {preview}\n" if preview else "")
                        + "\n*Mở mục **Tài liệu** (`/tai-lieu`) để đọc toàn văn PDF.*"
                    )
                else:
                    sections.append(
                        f"### Related Library Publication\n\n"
                        f"- **{title}** ({meta or 'N/A'})\n"
                        + (f"- **Notable chapters:** {preview}\n" if preview else "")
                        + "\n*Open **Documents** (`/tai-lieu`) to read the full PDF.*"
                    )

            # Add secondary related items if also strongly relevant
            related_lines = []
            for score, entry in kb_hits[1:3]:
                if score >= max(0.22, top_score * 0.65):
                    t_label = entry["title_vi" if is_vi else "title_en"]
                    related_lines.append(f"- **{t_label}**")
            if related_lines:
                heading = "**Chủ đề liên quan trong CSDL nội bộ:**" if is_vi else "**Related topics in local knowledge base:**"
                sections.append(heading + "\n" + "\n".join(related_lines))

        # Attach full-text PDF passages with citations [n] when document_index.db is available
        if pdf_hits:
            pdf_lines = [
                "### Trích dẫn từ Thư viện Tài liệu PDF" if is_vi else "### Passages from the PDF Document Library"
            ]
            for n, hit in enumerate(pdf_hits, 1):
                excerpt = hit["text"] if len(hit["text"]) <= 360 else hit["text"][:360].rsplit(" ", 1)[0] + "..."
                pdf_lines.append(f"{n}. \"{excerpt}\" [{n}]")
                sources.append({
                    "n": n,
                    "file_id": hit["file_id"],
                    "title": hit["title"],
                    "year": hit["year"],
                    "page": hit["page"],
                })
            sections.append("\n".join(pdf_lines))

        # Also check live gene search as a fallback if nothing else matched strongly
        if not sections:
            gene_hits = gene_cache.search_local_genes(effective_query, limit=4)
            if gene_hits:
                return self._format_genes(effective_query, gene_hits, is_vi), []

        if sections:
            return "\n\n".join(sections), sources

        if has_image:
            return self._image_guide(is_vi), []

        return self._welcome_message(is_vi, not_found_query=raw_query), []

    def _image_guide(self, is_vi: bool) -> str:
        if is_vi:
            return (
                "### Chẩn đoán nhanh bệnh sắn (Chế độ Local AI không cần API ngoài)\n\n"
                "Hãy mô tả thêm triệu chứng bạn thấy trên lá/thân/củ để Local AI tra cứu chính xác nhất. "
                "Các nhóm triệu chứng phổ biến nhất tại Việt Nam:\n\n"
                "1. **Khảm lá sắn (CMD - *SLCMV*):** Đốm vàng xen xanh, lá nhăn xoăn biến dạng. Môi giới: bọ phấn trắng (*Bemisia tabaci*). Giống kháng: **HN1, HN3, HN5**.\n"
                "2. **Chổi rồng (CWBD - nấm *Ceratobasidium theobromae*):** Chồi nách mọc cụm dày như chổi, lóng ngắn, lá nhỏ vàng, bó mạch củ hóa nâu.\n"
                "3. **Bạc lá vi khuẩn (CBB - *Xanthomonas*):** Đốm úng nước góc cạnh, ứa dịch nhựa vàng dưới lá, chết ngược ngọn.\n"
                "4. **Thối củ (*Phytophthora / Fusarium*):** Củ mềm nhũn, lõi nâu đen ở vùng đất úng nước."
            )
        return (
            "### Cassava Symptom Diagnostic Guide (100% Offline Local AI)\n\n"
            "Describe the symptoms you observe on leaves, stems, or roots for a targeted diagnosis:\n\n"
            "1. **Cassava Mosaic Disease (CMD - *SLCMV*):** Yellow-green mosaic mottling and leaf distortion; vectored by whiteflies (*Bemisia tabaci*). Resistant varieties: **HN1, HN3, HN5**.\n"
            "2. **Cassava Witches' Broom (CWBD - *Ceratobasidium theobromae*):** Proliferation of short axillary shoots, small yellow leaves, vascular browning.\n"
            "3. **Cassava Bacterial Blight (CBB - *Xanthomonas*):** Angular water-soaked leaf spots, gum exudation, and tip dieback.\n"
            "4. **Root Rot (*Phytophthora / Fusarium*):** Soft brown-black root decay in poorly drained soils."
        )

    def _welcome_message(self, is_vi: bool, not_found_query: str = "") -> str:
        st = self.stats()
        if is_vi:
            prefix = (
                f"Mình chưa tìm thấy thông tin khớp trực tiếp với **\"{not_found_query}\"** trong CSDL nội bộ.\n\n"
                if not_found_query
                else ""
            )
            return (
                f"{prefix}### Trợ lý AI Nội bộ Cassava Hub (100% Offline — Không phụ thuộc API)\n\n"
                f"Mô hình đã được huấn luyện trên toàn bộ dữ liệu khoa học của trang web "
                f"(**{st.get('varieties', 50)} giống sắn**, **{st.get('diseases', 20)} sâu bệnh hại**, "
                f"**{st.get('publications', 0)} ấn phẩm tài liệu**, và kết nối trực tiếp **36.299 gen *Manihot esculenta v8***):\n\n"
                "- **Tra cứu & so sánh giống sắn:** *\"So sánh KM94 và HN5\"*, *\"Giống sắn nào kháng bệnh khảm lá?\"*, *\"Top giống nhiều tinh bột nhất\"*\n"
                "- **Chẩn đoán & phòng trừ sâu bệnh:** *\"Triệu chứng và cách phòng trừ bệnh chổi rồng\"*, *\"Bệnh khảm lá sắn CMD\"*, *\"Bạc lá vi khuẩn CBB\"*\n"
                "- **Di truyền học & gen sắn:** *\"Gen MeGBSS1 có chức năng gì?\"*, *\"Locus CMD2\"*, *\"Độc tố HCN và gen CYP79D1\"*, *\"LOC110609003\"*\n"
                "- **Công cụ sinh tin học:** *\"Hướng dẫn dùng Local BLAST và thiết kế mồi PCR\"*"
            )
        prefix = (
            f"No direct match was found for **\"{not_found_query}\"** in the local knowledge base.\n\n"
            if not_found_query
            else ""
        )
        return (
            f"{prefix}### Cassava Hub Local AI Assistant (100% Offline — Zero External API)\n\n"
            f"Trained directly on all portal datasets (**{st.get('varieties', 50)} cassava varieties**, "
            f"**{st.get('diseases', 20)} pests & diseases**, **{st.get('publications', 0)} library publications**, "
            f"plus live search over **36,299 *Manihot esculenta v8* genes**). Try asking:\n\n"
            "- **Varieties:** *\"Compare KM94 and HN5\"*, *\"Which varieties resist CMD?\"*, *\"Top high-starch varieties\"*\n"
            "- **Diseases & IPM:** *\"Cassava witches' broom management\"*, *\"CMD symptoms\"*, *\"Bacterial blight CBB\"*\n"
            "- **Genomics:** *\"MeGBSS1 function\"*, *\"CMD2 locus\"*, *\"CYP79D1 cyanide safety\"*, *\"LOC110609003\"*"
        )


# Singleton instance used by the FastAPI chat router
local_ai = LocalCassavaAI()
