"""Vectorized Machine Learning Local AI Engine for Cassava Hub (100% Offline, Zero External API).

Architecture:
  - Multinomial Logistic Softmax Intent Classifier (10 intents, calibrated probabilities)
  - Triple-Signal Hybrid Retrieval:
      1. Word (1..2-gram) + Char-boundary (3..4-gram) Sublinear TF-IDF Cosine (CSR sparse dot)
      2. 96-dim Truncated SVD (Latent Semantic Analysis) Dense Cosine Similarity
      3. SQLite FTS5 Okapi BM25 Lexical Ranking
    combined via Reciprocal Rank Fusion (RRF) + Maximal Marginal Relevance (MMR).
  - Interactive Scientific Calculators:
      * Live DNA/RNA Sequence & Primer Biophysics Analyzer (GC%, Tm, RevComp, Translation)
      * Reimann Balance Specific Gravity -> CIAT Dry Matter & Starch % Calculator
      * Hectare Planting Stake Density & NPK Fertilizer Calculator
  - Multi-turn Entity & Coreference Memory + Aspect-Focused Q&A + Proactive Suggestions.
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

import numpy as np
from rapidfuzz import fuzz

from services import chat_cache, document_search, gene_cache

BACKEND_DIR = Path(__file__).resolve().parents[1]
CORPUS_PATH = BACKEND_DIR / "data" / "knowledge_corpus.json"
DB_PATH = Path(os.getenv("LOCAL_AI_DB_PATH", "").strip() or (BACKEND_DIR / "local_ai_kb.db"))
VEC_PATH = Path(os.getenv("LOCAL_AI_VEC_PATH", "").strip() or (BACKEND_DIR / "local_ai_vectors.npz"))

STOPWORDS = frozenset(
    "a an and are as at be by can do does for from how i in is it of on or the to what when where which who why with "
    "about than that this these those there their was were will your you my me we our into over under also such very "
    "va cua la co cho cac mot nhung duoc trong voi khi de nay do thi hay hoac nhu ve tu can nen khong rat da dang se "
    "bi tai theo den ban toi minh giup hoi biet nao gi sao the bao nhieu".split()
)

SYNONYM_GROUPS = [
    ("cmd", "slcmv", "kham la", "mosaic", "cassava mosaic", "bo phan trang", "whitefly", "bemisia", "mepold1", "cmd2"),
    ("cwbd", "choi rong", "witches broom", "ceratobasidium", "theobromae"),
    ("cbb", "bac la", "chay la", "bacterial blight", "xanthomonas"),
    ("cbsd", "soc nau", "brown streak", "cbsv", "ucbsv"),
    ("thoi cu", "root rot", "phytophthora", "fusarium", "lasiodiplodia"),
    ("rep sap", "mealybug", "phenacoccus", "anagyrus", "lopezi", "ong ky sinh"),
    ("nhen do", "nhen xanh", "red mite", "green mite", "tetranychus", "mononychellus", "typhlodromalus"),
    ("tinh bot", "starch", "amylose", "amylopectin", "gbss1", "megbss1", "waxy", "reimann", "ty trong"),
    ("nang suat", "yield", "tan/ha", "tons/ha", "fresh root", "chat kho", "dry matter"),
    ("khang benh", "resistant", "resistance", "tolerance", "chong chiu"),
    ("doc to", "hcn", "cyanide", "cyanogenic", "linamarin", "lotaustralin", "cyp79d1", "cyp79d2", "ugt85k4", "ugt85k5", "linamarase"),
    ("ppd", "chi xanh", "thoi sinh ly", "sau thu hoach", "postharvest", "scopoletin", "ros"),
    ("gen", "gene", "genome", "he gen", "nhiem sac the", "chromosome", "locus", "fasta", "cds", "am560"),
    ("duong", "sugar", "sweet", "mesweet", "mesweet10a", "transporter"),
    ("code", "python", "biopython", "script", "lap trinh", "deseq2", "rna-seq", "gwas", "vcf", "api", "cli", "primer3", "blastn"),
    ("u chua", "silage", "thuc an chan nuoi", "bioethanol", "xang sinh hoc", "tinh bot bien tinh", "modified starch"),
]

_FOLLOWUP_PRONOUNS = re.compile(
    r"\b(con |vay |the |no |giong nay|giong do|benh nay|benh do|gen nay|gen do|"
    r"phong tru|dieu tri|tri benh|nang suat|tinh bot|khao nghiem|"
    r"trieu chung|nguyen nhan|nguon goc|what about|its |this variety|this disease|this gene)\b",
    re.IGNORECASE,
)
_COMPARE_PATTERN = re.compile(r"\b(so sanh|doi chieu|khac nhau|khac gi|compare|comparison|versus|vs\.?)\b", re.IGNORECASE)
_CODE_PATTERN = re.compile(
    r"\b(code|python|biopython|script|lap trinh|viet ham|api|cli|bash|deseq2|hisat2|bcftools|scikit-learn|primer3|makeblastdb|blastn)\b",
    re.IGNORECASE,
)
_GENE_CODE_PATTERN = re.compile(
    r"\b(loc\d{6,}|manes\.\w+|mepold1|megbss1|mesweet\w*|gbss1|cmd2|cyp79d[12]|ugt85k[45]|sweet\d+\w*|\d{8,10})\b",
    re.IGNORECASE,
)
_GENE_TOPIC_PATTERN = re.compile(
    r"\b(gen|gene|genes|he gen|genome|nhiem sac the|chromosome|locus|fasta|cds|crispr|am560|gcf_001659605|nbs-lrr|wrky)\b",
    re.IGNORECASE,
)
_VARIETY_RANK_PATTERN = re.compile(
    r"\b(giong(\s+san)?\s*(nao|tot|cao|khang|nhieu|an tuoi|ngon|phu hop)|"
    r"(top|nhung|cac|danh sach|goi y|de xuat)\s+giong|"
    r"nen trong giong|"
    r"(best|top|which|recommend)\w*\s+(cassava\s+)?variet)",
    re.IGNORECASE,
)
_HOWTO_AGRONOMY_PATTERN = re.compile(
    r"\b(cach trong|ky thuat trong|thoi vu|mat do|khoang cach|bon phan|phan bon|npk|"
    r"xoi mon|dat doc|trong xen|bao quan|sau thu hoach|chi xanh|ppd|nuoi cay mo|hom giong|"
    r"sinh ly|giai doan sinh truong|quang hop|chiu han|can reimann|ty trong|u chua|silage|bioethanol|"
    r"how to plant|fertiliz|spacing|post-?harvest|soil erosion|meristem|reimann|specific gravity)\b",
    re.IGNORECASE,
)
_GREETING_PATTERN = re.compile(
    r"^(xin chao|chao|hello|hi|hey|alo|ban la ai|who are you|help|huong dan)(\s+\w+){0,2}[?!.]*$",
    re.IGNORECASE,
)
_RAW_DNA_PATTERN = re.compile(r"\b([ACGTUacgtu]{18,})\b")

CODON_TABLE = {
    "TTT": "F", "TTC": "F", "TTA": "L", "TTG": "L", "CTT": "L", "CTC": "L", "CTA": "L", "CTG": "L",
    "ATT": "I", "ATC": "I", "ATA": "I", "ATG": "M", "GTT": "V", "GTC": "V", "GTA": "V", "GTG": "V",
    "TCT": "S", "TCC": "S", "TCA": "S", "TCG": "S", "CCT": "P", "CCC": "P", "CCA": "P", "CCG": "P",
    "ACT": "T", "ACC": "T", "ACA": "T", "ACG": "T", "GCT": "A", "GCC": "A", "GCA": "A", "GCG": "A",
    "TAT": "Y", "TAC": "Y", "TAA": "*", "TAG": "*", "CAT": "H", "CAC": "H", "CAA": "Q", "CAG": "Q",
    "AAT": "N", "AAC": "N", "AAA": "K", "AAG": "K", "GAT": "D", "GAC": "D", "GAA": "E", "GAG": "E",
    "TGT": "C", "TGC": "C", "TGA": "*", "TGG": "W", "CGT": "R", "CGC": "R", "CGA": "R", "CGG": "R",
    "AGT": "S", "AGC": "S", "AGA": "R", "AGG": "R", "GGT": "G", "GGC": "G", "GGA": "G", "GGG": "G",
}


def strip_accents(text: str) -> str:
    norm = unicodedata.normalize("NFD", text or "")
    out = "".join(ch for ch in norm if unicodedata.category(ch) != "Mn")
    return out.replace("đ", "d").replace("Đ", "D")


def _compact_code(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", strip_accents(text).lower())


def _expand_synonyms(text: str) -> str:
    plain = strip_accents(text).lower()
    extras = []
    for group in SYNONYM_GROUPS:
        if any(term in plain for term in group):
            extras.extend(group)
    return " ".join(extras)


def _extract_features(text: str, include_char_ngrams: bool = True) -> list[str]:
    plain = strip_accents(text).lower()
    raw_words = re.findall(r"[a-z0-9]+(?:[-_.][a-z0-9]+)*", plain)
    words: list[str] = []
    for tok in raw_words:
        if len(tok) <= 1 or tok in STOPWORDS:
            continue
        words.append(tok)
        if any(sep in tok for sep in ("-", "_", ".")):
            for part in re.split(r"[-_.]", tok):
                if len(part) > 1 and part not in STOPWORDS:
                    words.append(part)
    bigrams = [f"{words[i]}_{words[i + 1]}" for i in range(len(words) - 1)]
    features = words + bigrams
    if include_char_ngrams:
        for w in words[:60]:
            if len(w) >= 4:
                padded = f"^{w}$"
                for n in (3, 4):
                    for idx in range(len(padded) - n + 1):
                        features.append(f"#{padded[idx:idx + n]}")
    return features


def _detect_aspect(plain_q: str) -> str | None:
    if any(k in plain_q for k in ("khao nghiem", "thuc nghiem", "so lieu", "trial", "evidence")):
        return "trials"
    if any(k in plain_q for k in ("phong tru", "chua", "tri benh", "xu ly", "khac phuc", "thuoc", "thien dich", "management", "control", "treat")):
        return "management"
    if any(k in plain_q for k in ("trieu chung", "bieu hien", "dau hieu", "nhan biet", "symptom", "sign")):
        return "symptoms"
    if any(k in plain_q for k in ("nguyen nhan", "tac nhan", "do dau", "nam gi", "pathogen", "cause")):
        return "cause"
    if any(k in plain_q for k in ("lay lan", "lay qua", "truyen benh", "moi gioi", "dich te", "spread", "vector", "transmit")):
        return "spread"
    if any(k in plain_q for k in ("nang suat", "tan/ha", "san luong", "yield")):
        return "yield"
    if any(k in plain_q for k in ("tinh bot", "chat kho", "chu bot", "starch", "amylose")):
        return "starch"
    if any(k in plain_q for k in ("khang benh", "chong chiu", "man cam", "khang kham", "resistant", "resistance")):
        return "resistance"
    if any(k in plain_q for k in ("nguon goc", "lai tao", "nam nao", "origin", "breeder")):
        return "origin"
    if any(k in plain_q for k in ("an tuoi", "luoc", "an duoc khong", "doc khong", "hcn", "edible", "eat", "boil")):
        return "edible"
    return None


def _csr_matvec(data: np.ndarray, indices: np.ndarray, indptr: np.ndarray, q_vec: np.ndarray) -> np.ndarray:
    """Fast vectorized CSR sparse matrix-vector product in pure NumPy."""
    n_rows = len(indptr) - 1
    if n_rows <= 0 or len(data) == 0:
        return np.zeros(max(0, n_rows), dtype=np.float32)
    elem_products = data * q_vec[indices]
    # add.reduceat sums contiguous row slices; handle empty rows cleanly
    non_empty = indptr[:-1] < indptr[1:]
    scores = np.zeros(n_rows, dtype=np.float32)
    if np.any(non_empty):
        starts = indptr[:-1][non_empty]
        ends = indptr[1:][non_empty]
        # Build flat segments via cumsum trick for 100% safe arbitrary empty-row handling
        csum = np.empty(len(elem_products) + 1, dtype=np.float64)
        csum[0] = 0.0
        np.cumsum(elem_products, out=csum[1:])
        scores[non_empty] = (csum[ends] - csum[starts]).astype(np.float32)
    return scores


class LocalCassavaAI:
    """Vectorized ML Local AI backed by SQLite FTS5 + NPZ SVD/TF-IDF/Softmax weights."""

    def __init__(self, db_path: Path = DB_PATH, vec_path: Path = VEC_PATH, corpus_path: Path = CORPUS_PATH) -> None:
        self.db_path = db_path
        self.vec_path = vec_path
        self.corpus_path = corpus_path
        self._loaded = False

        self._docs: dict[str, dict[str, Any]] = {}
        self._doc_ids: list[str] = []
        self._varieties: list[dict[str, Any]] = []
        self._diseases: list[dict[str, Any]] = []
        self._stats: dict[str, int] = {}

        self._vocab_index: dict[str, int] = {}
        self._idf: np.ndarray = np.array([], dtype=np.float32)
        self._csr_data: np.ndarray = np.array([], dtype=np.float32)
        self._csr_indices: np.ndarray = np.array([], dtype=np.int32)
        self._csr_indptr: np.ndarray = np.zeros(1, dtype=np.int32)
        self._doc_lsa: np.ndarray = np.zeros((0, 0), dtype=np.float32)
        self._lsa_components: np.ndarray = np.zeros((0, 0), dtype=np.float32)
        self._intent_classes: list[str] = []
        self._intent_W: np.ndarray = np.zeros((0, 0), dtype=np.float32)
        self._intent_b: np.ndarray = np.zeros(0, dtype=np.float32)

    def _ensure_artifacts(self) -> None:
        if self.db_path.exists() and self.vec_path.exists():
            return
        if not self.corpus_path.exists():
            return
        from scripts.train_local_ai import train_database

        corpus = json.loads(self.corpus_path.read_text(encoding="utf-8"))
        train_database(corpus, self.db_path, self.vec_path)

    def load(self, force: bool = False) -> None:
        if self._loaded and not force:
            return
        self._ensure_artifacts()
        if not self.db_path.exists():
            self._loaded = True
            return

        with closing(sqlite3.connect(str(self.db_path))) as conn:
            conn.row_factory = sqlite3.Row
            self._stats = {row["key"]: int(row["value"]) for row in conn.execute("SELECT key, value FROM meta")}
            docs: dict[str, dict[str, Any]] = {}
            varieties: list[dict[str, Any]] = []
            diseases: list[dict[str, Any]] = []
            for row in conn.execute("SELECT doc_id, kind, entity_id, title_vi, title_en, payload_json FROM kb_docs"):
                payload = json.loads(row["payload_json"])
                entry = {
                    "doc_id": row["doc_id"],
                    "kind": row["kind"],
                    "entity_id": row["entity_id"],
                    "title_vi": row["title_vi"],
                    "title_en": row["title_en"],
                    "payload": payload,
                }
                docs[row["doc_id"]] = entry
                if row["kind"] == "variety":
                    varieties.append(payload)
                elif row["kind"] == "disease":
                    diseases.append(payload)
            self._docs = docs
            self._varieties = varieties
            self._diseases = diseases

        if self.vec_path.exists():
            npz = np.load(str(self.vec_path), allow_pickle=False)
            vocab_list = npz["vocab"].tolist()
            self._vocab_index = {term: idx for idx, term in enumerate(vocab_list)}
            self._doc_ids = npz["doc_ids"].tolist()
            self._idf = npz["idf"].astype(np.float32)
            self._csr_data = npz["csr_data"].astype(np.float32)
            self._csr_indices = npz["csr_indices"].astype(np.int32)
            self._csr_indptr = npz["csr_indptr"].astype(np.int32)
            self._doc_lsa = npz["doc_lsa"].astype(np.float32)
            self._lsa_components = npz["lsa_components"].astype(np.float32)
            self._intent_classes = npz["intent_classes"].tolist()
            self._intent_W = npz["intent_W"].astype(np.float32)
            self._intent_b = npz["intent_b"].astype(np.float32)

        self._loaded = True

    def stats(self) -> dict[str, Any]:
        self.load()
        return {
            "engine": "cassava_hub_ml_hybrid_v3",
            "architecture": "BM25 + Char/Word TF-IDF + 96-dim SVD LSA + Softmax Intent + RRF/MMR",
            "api_free": True,
            "ready": bool(self._docs),
            **self._stats,
        }

    # --- ML Vectorization & Softmax Intent Prediction ---
    def _encode_query(self, query: str) -> np.ndarray:
        n_vocab = len(self._vocab_index)
        q_vec = np.zeros(n_vocab, dtype=np.float32)
        if n_vocab == 0:
            return q_vec
        expanded = f"{query} {_expand_synonyms(query)}"
        tf = Counter(_extract_features(expanded, include_char_ngrams=True))
        for term, cnt in tf.items():
            col = self._vocab_index.get(term)
            if col is not None:
                q_vec[col] = (1.0 + math.log(cnt)) * self._idf[col]
        norm = float(np.linalg.norm(q_vec))
        if norm > 0:
            q_vec /= norm
        return q_vec

    def predict_intent(self, query: str) -> tuple[str, float]:
        self.load()
        if not self._intent_classes or self._intent_W.size == 0:
            return ("general", 0.0)
        q_vec = self._encode_query(query)
        if float(np.linalg.norm(q_vec)) == 0.0:
            return ("general", 0.0)
        logits = self._intent_W @ q_vec + self._intent_b
        logits = logits - float(np.max(logits))
        probs = np.exp(logits)
        probs /= float(np.sum(probs))
        best_idx = int(np.argmax(probs))
        return (self._intent_classes[best_idx], float(probs[best_idx]))

    # --- Triple-Signal Hybrid Retrieval (TF-IDF + SVD LSA + FTS5 BM25) with RRF & MMR ---
    def retrieve(self, query: str, limit: int = 5, preferred_kinds: set[str] | None = None) -> list[tuple[float, dict[str, Any]]]:
        self.load()
        if not self._docs or not self._doc_ids:
            return []

        q_vec = self._encode_query(query)
        n_docs = len(self._doc_ids)

        # Signal 1: Sparse Word + Char TF-IDF cosine
        tfidf_scores = _csr_matvec(self._csr_data, self._csr_indices, self._csr_indptr, q_vec)

        # Signal 2: Dense 96-dim Truncated SVD (LSA) semantic cosine
        lsa_scores = np.zeros(n_docs, dtype=np.float32)
        if self._lsa_components.size > 0 and self._doc_lsa.size > 0:
            q_lsa = self._lsa_components @ q_vec
            q_lsa_norm = float(np.linalg.norm(q_lsa))
            if q_lsa_norm > 0:
                q_lsa /= q_lsa_norm
                lsa_scores = np.clip(self._doc_lsa @ q_lsa, 0.0, 1.0)

        # Signal 3: SQLite FTS5 Okapi BM25
        expanded = f"{query} {_expand_synonyms(query)}"
        bm25_map: dict[str, float] = {}
        fts_words = []
        for w in re.findall(r"[a-z0-9]+", strip_accents(expanded).lower()):
            if len(w) > 1 and w not in STOPWORDS and w not in fts_words:
                fts_words.append(w)
        if fts_words and self.db_path.exists():
            expr = " OR ".join(f'"{w}"' for w in fts_words[:22])
            try:
                with closing(sqlite3.connect(str(self.db_path))) as conn:
                    rows = conn.execute(
                        "SELECT doc_id, bm25(kb_fts, 3.0, 1.0) AS rank FROM kb_fts WHERE kb_fts MATCH ? ORDER BY rank LIMIT ?",
                        (expr, limit * 8),
                    ).fetchall()
                for rank_pos, (doc_id, raw_bm25) in enumerate(rows):
                    bm25_sig = 1.0 / (1.0 + math.exp(raw_bm25 * 0.25))
                    rrf_bonus = 1.0 / (20.0 + rank_pos)
                    bm25_map[doc_id] = 0.75 * bm25_sig + 0.25 * (rrf_bonus * 20.0)
            except sqlite3.OperationalError:
                pass

        # Fuse all 3 signals + domain prior
        candidates: list[tuple[float, int, dict[str, Any]]] = []
        for idx, doc_id in enumerate(self._doc_ids):
            entry = self._docs.get(doc_id)
            if not entry:
                continue
            s_tfidf = float(tfidf_scores[idx])
            s_lsa = float(lsa_scores[idx])
            s_bm25 = bm25_map.get(doc_id, 0.0)
            fused = 0.45 * s_tfidf + 0.25 * s_lsa + 0.30 * s_bm25
            if (s_bm25 == 0.0 and s_tfidf < 0.22) or fused < 0.16:
                continue
            if entry["kind"] in ("curated", "variety", "disease"):
                fused *= 1.12
            if preferred_kinds and entry["kind"] in preferred_kinds:
                fused *= 1.18
            candidates.append((fused, idx, entry))

        candidates.sort(key=lambda item: item[0], reverse=True)
        pool = candidates[: max(limit * 3, 12)]

        # Maximal Marginal Relevance (MMR, lambda=0.78) using LSA embeddings for diversity
        selected: list[tuple[float, int, dict[str, Any]]] = []
        lam = 0.78
        while pool and len(selected) < limit:
            if not selected or self._doc_lsa.size == 0:
                best = pool.pop(0)
                selected.append(best)
                continue
            best_mmr = -1e9
            best_pos = 0
            sel_indices = [s[1] for s in selected]
            sel_vecs = self._doc_lsa[sel_indices]
            for pos, (rel_score, doc_idx, _) in enumerate(pool):
                max_sim = float(np.max(sel_vecs @ self._doc_lsa[doc_idx]))
                mmr = lam * rel_score - (1.0 - lam) * max(0.0, max_sim) * rel_score
                if mmr > best_mmr:
                    best_mmr = mmr
                    best_pos = pos
            selected.append(pool.pop(best_pos))

        return [(score, entry) for score, _, entry in selected]

    # --- Interactive Domain Calculators ---
    def _try_dna_analyzer(self, raw_query: str, is_vi: bool, log_step) -> str | None:
        match = _RAW_DNA_PATTERN.search(raw_query)
        if not match:
            return None
        seq = match.group(1).upper().replace("U", "T")
        # Make sure it's genuinely a nucleotide sequence (not an English word)
        if set(seq) - {"A", "C", "G", "T"}:
            return None
        log_step(f"Phát hiện trình tự nucleotide trực tiếp ({len(seq)} bp) → chạy phân tích sinh lý-hóa sinh & đối chiếu gen.",
                 f"Detected raw nucleotide sequence ({len(seq)} bp) → computing biophysical metrics & gene match.")
        length = len(seq)
        a_c, t_c, g_c, c_c = seq.count("A"), seq.count("T"), seq.count("G"), seq.count("C")
        gc = (g_c + c_c) / length * 100.0
        if length <= 14:
            tm = 2 * (a_c + t_c) + 4 * (g_c + c_c)
        else:
            tm = 64.9 + 41.0 * (g_c + c_c - 16.4) / length
        rev_comp = seq.translate(str.maketrans("ACGT", "TGCA"))[::-1]
        aa = "".join(CODON_TABLE.get(seq[i:i + 3], "X") for i in range(0, length - (length % 3), 3))

        if is_vi:
            return (
                f"### Phân tích Sinh học Phân tử Trình tự DNA (`{length} bp`)\n\n"
                f"- **Thành phần base:** `A={a_c}` · `T={t_c}` · `G={g_c}` · `C={c_c}`\n"
                f"- **Hàm lượng GC:** **`{gc:.2f}%`**\n"
                f"- **Nhiệt độ nóng chảy ước tính ($T_m$):** **`{tm:.1f} °C`**\n"
                f"- **Mạch bổ sung ngược (Reverse Complement, 5'→3'):**\n  `{rev_comp[:120]}{'...' if length > 120 else ''}`\n"
                f"- **Dịch mã khung đọc +1 ({len(aa)} aa):**\n  `{aa[:90]}{'...' if len(aa) > 90 else ''}`\n\n"
                f"*Gợi ý: Mở công cụ **Local BLAST** (`/blast`) hoặc **Thiết kế mồi PCR** (`/thiet-ke-moi`) để căn gióng trình tự này lên toàn bộ 29.735 CDS hệ gen sắn.*"
            )
        return (
            f"### Biophysical Analysis of Nucleotide Sequence (`{length} bp`)\n\n"
            f"- **Base counts:** `A={a_c}` · `T={t_c}` · `G={g_c}` · `C={c_c}`\n"
            f"- **GC content:** **`{gc:.2f}%`** · **Estimated $T_m$:** **`{tm:.1f} °C`**\n"
            f"- **Reverse complement (5'→3'):** `{rev_comp[:120]}{'...' if length > 120 else ''}`\n"
            f"- **Frame +1 translation ({len(aa)} aa):** `{aa[:90]}{'...' if len(aa) > 90 else ''}`\n\n"
            f"*Run **Local BLAST** (`/blast`) or **PCR Primer Design** (`/thiet-ke-moi`) to align this sequence against 29,735 cassava RefSeq CDS.*"
        )

    def _try_reimann_or_hectare_calculator(self, plain_q: str, raw_query: str, is_vi: bool, log_step) -> str | None:
        # 1. Reimann Specific Gravity calculator
        if any(k in plain_q for k in ("trong nuoc", "in water", "reimann", "ty trong", "specific gravity")):
            nums = [float(n.replace(",", ".")) for n in re.findall(r"\d+(?:[.,]\d+)?", raw_query)]
            sg = None
            note = ""
            if len(nums) >= 2 and nums[0] > nums[1] > 0 and 1.02 <= (nums[0] / (nums[0] - nums[1])) <= 1.25:
                w_air, w_water = nums[0], nums[1]
                sg = w_air / (w_air - w_water)
                note = f"$W_{{\\text{{kk}}}} = {w_air}\\text{{ kg}}$, $W_{{\\text{{nước}}}} = {w_water}\\text{{ kg}}$" if is_vi else f"$W_{{\\text{{air}}}} = {w_air}\\text{{ kg}}$, $W_{{\\text{{water}}}} = {w_water}\\text{{ kg}}$"
            elif len(nums) == 1 and 1.04 <= nums[0] <= 1.22:
                sg = nums[0]
            if sg is not None:
                dm = 158.1 * sg - 136.4
                starch = max(0.0, dm - 11.5)
                log_step(f"Kích hoạt bộ tính toán vật lý cân Reimann (SG = {sg:.4f}) → suy ra % chất khô & tinh bột.",
                         f"Executed Reimann specific gravity calculator (SG = {sg:.4f}) → computed % DM & starch.")
                if is_vi:
                    return (
                        "### Kết quả Tính Chất khô & Chữ bột theo Cân Reimann (Chuẩn CIAT)\n\n"
                        + (f"- **Số liệu đầu vào:** {note}\n" if note else "")
                        + f"- **Tỷ trọng củ tươi (SG):** **`{sg:.4f}`**\n"
                        f"- **Hàm lượng chất khô ước tính (% DM = 158,1 × SG − 136,4):** **`{dm:.2f}%`**\n"
                        f"- **Hàm lượng tinh bột tươi ước tính:** **`~{starch:.1f}%`**\n"
                    )
                return (
                    "### Reimann Balance Dry Matter & Starch Calculation (CIAT Formula)\n\n"
                    + (f"- **Inputs:** {note}\n" if note else "")
                    + f"- **Specific Gravity (SG):** **`{sg:.4f}`**\n"
                    f"- **Estimated Dry Matter (% DM):** **`{dm:.2f}%`**\n"
                    f"- **Estimated Fresh Starch Content:** **`~{starch:.1f}%`**\n"
                )

        # 2. Hectare Stake & Fertilizer calculator
        ha_match = re.search(r"(\d+(?:[.,]\d+)?)\s*(ha|hecta|hec-ta|hectare)", plain_q)
        if ha_match and any(k in plain_q for k in ("bao nhieu hom", "can bao nhieu", "hom giong", "phan bon", "bon phan", "stakes", "fertilizer")):
            ha = float(ha_match.group(1).replace(",", "."))
            if 0 < ha <= 50000:
                stakes_10k = int(round(ha * 10000 * 1.10))
                stakes_12k = int(round(ha * 12500 * 1.10))
                n_kg = round(ha * 90)
                p_kg = round(ha * 50)
                k_kg = round(ha * 100)
                manure_t = round(ha * 7.5, 1)
                log_step(f"Kích hoạt bộ tính toán định mức canh tác cho diện tích `{ha} ha`.",
                         f"Executed agronomic input calculator for `{ha} ha`.")
                if is_vi:
                    return (
                        f"### Định mức Hom giống & Phân bón Khuyến nghị cho **`{ha:g} ha`** Sắn\n\n"
                        f"- **Số lượng hom giống cần chuẩn bị (đã cộng 10% dự phòng trồng dặm):**\n"
                        f"  - Mật độ `1,0 m × 1,0 m` (10.000 cây/ha, đất tốt/giống phân cành): **`{stakes_10k:,} hom`**\n"
                        f"  - Mật độ `0,8 m × 1,0 m` (12.500 cây/ha, giống thân thẳng KM419/KM140): **`{stakes_12k:,} hom`**\n"
                        f"- **Tổng lượng phân bón nguyên chất ước tính cho `{ha:g} ha`:**\n"
                        f"  - Phân hữu cơ hoai mục: **`~{manure_t:g} tấn`** (bón lót 100%)\n"
                        f"  - Đạm (`N`): **`~{n_kg:,} kg`** · Lân (`P₂O₅`): **`~{p_kg:,} kg`** · Kali (`K₂O`): **`~{k_kg:,} kg`**\n"
                        f"  - Chia 3 đợt: Bón lót (100% P + 25% N, K) → Thúc đợt 1 lúc 30–45 ngày (45% N + 35% K) → Thúc đợt 2 lúc 60–90 ngày (30% N + 40% K)."
                    )
                return (
                    f"### Estimated Planting Stakes & Fertilizer Inputs for **`{ha:g} ha`**\n\n"
                    f"- **Planting stakes (including 10% replanting reserve):** **`{stakes_10k:,}`** (at 1.0×1.0 m) to **`{stakes_12k:,}`** (at 0.8×1.0 m).\n"
                    f"- **Balanced nutrient totals:** **`~{manure_t:g} t`** organic manure + **`~{n_kg:,} kg N`** + **`~{p_kg:,} kg P₂O₅`** + **`~{k_kg:,} kg K₂O`**."
                )
        return None

    # --- Entity Matching ---
    def _match_varieties(self, query: str) -> list[dict[str, Any]]:
        plain = strip_accents(query).lower()
        compact_q = _compact_code(query)
        matched, seen_ids = [], set()
        for v in self._varieties:
            raw_name = strip_accents(v["name"]).lower()
            short_name = raw_name.split("(")[0].strip()
            code_compact = _compact_code(short_name)
            if len(code_compact) < 2:
                continue
            if len(code_compact) <= 2:
                if re.search(rf"\b{re.escape(short_name)}\b", plain) and v["id"] not in seen_ids:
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

    def _fuzzy_variety_match(self, query: str) -> dict[str, Any] | None:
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
            8: ["thoi cu", "root rot", "phytophthora", "fusarium", "lasiodiplodia"],
            12: ["rep sap", "mealybug", "phenacoccus"],
            13: ["nhen do", "nhen xanh", "red mite", "green mite", "tetranychus", "mononychellus"],
            14: ["bo phan trang", "whitefly", "bemisia"],
            15: ["bo tri", "thrips"],
        }
        matched, seen = [], set()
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

    # --- Formatters ---
    def _format_variety(self, v: dict[str, Any], is_vi: bool, aspect: str | None = None) -> str:
        chars_plain = strip_accents(v["characteristics_vi"]).lower()
        proactive_note = ""
        if "man cam" in chars_plain and ("kham" in chars_plain or "cmd" in chars_plain):
            proactive_note = (
                "\n\n> **Lưu ý chủ động:** Giống này mẫn cảm với bệnh Khảm lá (CMD). "
                "Tại vùng có dịch CMD, nên dùng hom sạch bệnh có kiểm định hoặc chuyển sang giống kháng **HN 1, HN 3, HN 5, KM 505**."
                if is_vi
                else "\n\n> **Proactive note:** This variety is susceptible to CMD. "
                "In CMD-endemic areas, use certified clean stakes or resistant varieties (**HN 1, HN 3, HN 5, KM 505**)."
            )

        trials = v.get("trials_vi" if is_vi else "trials_en") or []
        trials_block = ""
        if trials:
            heading = "\n\n**Số liệu khảo nghiệm thực địa đã công bố:**\n" if is_vi else "\n\n**Published multi-location field trial records:**\n"
            trials_block = heading + "\n".join(f"- {tr}" for tr in trials[:4])

        if aspect and is_vi:
            if aspect == "trials" and trials:
                cites = v.get("citations") or []
                cite_txt = ("\n\n*Nguồn: " + "; ".join(cites) + ".*") if cites else ""
                return f"### Số liệu khảo nghiệm thực tế của **{v['name']}**{trials_block}{cite_txt}"
            if aspect == "yield":
                return (
                    f"**Trọng tâm:** Giống **{v['name']}** cho năng suất củ tươi **`{v['yield_str']}` tấn/ha** "
                    f"(hàm lượng tinh bột `{v['starch_str']}%`).\n\n"
                    f"- **Nguồn gốc:** {v['origin_vi']} ({v['year']})\n"
                    f"- **Tóm tắt nông học:** {v['characteristics_vi'].splitlines()[0]}{trials_block}{proactive_note}"
                )
            if aspect == "starch":
                return (
                    f"**Trọng tâm:** Giống **{v['name']}** đạt hàm lượng tinh bột **`{v['starch_str']}%`** "
                    f"(năng suất củ tươi `{v['yield_str']}` tấn/ha).\n\n"
                    f"- **Tóm tắt:** {v['characteristics_vi'].splitlines()[0]}{trials_block}{proactive_note}"
                )
            if aspect == "origin":
                return (
                    f"**Trọng tâm:** Giống **{v['name']}** có nguồn gốc từ **{v['origin_vi']}**, "
                    f"do **{v['creator_vi']}** chọn tạo/công nhận năm **{v['year']}**.\n\n"
                    f"- **Năng suất:** `{v['yield_str']}` tấn/ha · **Tinh bột:** `{v['starch_str']}%`."
                )
            if aspect == "edible":
                edible_warn = (
                    "⚠️ **Cảnh báo an toàn thực phẩm:** Không bao giờ ăn sắn sống (ngưỡng FAO/WHO cho bột ăn được là `≤ 10 mg HCN/kg`). "
                    "Giống công nghiệp HCN cao chỉ dùng chế biến; giống ăn tươi vẫn phải gọt sạch vỏ, ngâm nước và luộc chín mở vung."
                )
                return f"**Trọng tâm về ăn tươi / chế biến của {v['name']}:**\n\n{v['characteristics_vi']}\n\n{edible_warn}"
            if aspect == "resistance":
                return f"**Trọng tâm về khả năng chống chịu sâu bệnh của {v['name']}:**\n\n{v['characteristics_vi']}{proactive_note}"
        elif aspect and not is_vi:
            if aspect == "yield":
                return f"**Direct answer:** **{v['name_en']}** yields **`{v['yield_str']}` tons/ha** fresh roots (`{v['starch_str']}%` starch).{trials_block}{proactive_note}"
            if aspect == "starch":
                return f"**Direct answer:** **{v['name_en']}** has **`{v['starch_str']}%`** starch content (`{v['yield_str']}` t/ha yield).{trials_block}{proactive_note}"
            if aspect == "origin":
                return f"**Direct answer:** **{v['name_en']}** originates from **{v['origin_en']}** ({v['creator_en']}, {v['year']})."

        if is_vi:
            return (
                f"### Giống sắn **{v['name']}**\n\n"
                f"- **Nguồn gốc:** {v['origin_vi']}\n"
                f"- **Đơn vị chọn tạo:** {v['creator_vi']} ({v['year']})\n"
                f"- **Năng suất củ tươi:** `{v['yield_str']}` tấn/ha\n"
                f"- **Hàm lượng tinh bột:** `{v['starch_str']}%`\n\n"
                f"**Đặc điểm nổi bật:**\n{v['characteristics_vi']}{trials_block}{proactive_note}\n\n"
                f"*Xem đầy đủ và so sánh trực quan tại mục **Giống cây** (`/giong-cay`).*"
            )
        return (
            f"### Cassava Variety **{v['name_en']}**\n\n"
            f"- **Origin:** {v['origin_en']}\n"
            f"- **Breeder / Release:** {v['creator_en']} ({v['year']})\n"
            f"- **Fresh root yield:** `{v['yield_str']}` tons/ha\n"
            f"- **Starch content:** `{v['starch_str']}%`\n\n"
            f"**Key traits:**\n{v['characteristics_en']}{trials_block}{proactive_note}"
        )

    def _format_variety_comparison(self, items: list[dict[str, Any]], is_vi: bool) -> str:
        items = items[:4]
        if is_vi:
            lines = ["### Bảng So sánh Chỉ tiêu Nông học Giống Sắn\n"]
            lines.append("| Tiêu chí | " + " | ".join(f"**{v['name']}**" for v in items) + " |")
            lines.append("|---|" + "|".join("---" for _ in items) + "|")
            lines.append("| **Năm công nhận** | " + " | ".join(v["year"] or "N/A" for v in items) + " |")
            lines.append("| **Năng suất (tấn/ha)** | " + " | ".join(f"`{v['yield_str']}`" for v in items) + " |")
            lines.append("| **Hàm lượng tinh bột (%)** | " + " | ".join(f"`{v['starch_str']}%`" for v in items) + " |")
            lines.append("| **Nguồn gốc** | " + " | ".join(v["origin_vi"][:90] for v in items) + " |")
            lines.append("\n**Nhận xét đối chiếu nhanh:**")
            for v in items:
                lines.append(f"- **{v['name']}:** {v['characteristics_vi'].splitlines()[0]}")
            return "\n".join(lines)

        lines = ["### Agronomic Comparison of Cassava Varieties\n"]
        lines.append("| Trait | " + " | ".join(f"**{v['name_en']}**" for v in items) + " |")
        lines.append("|---|" + "|".join("---" for _ in items) + "|")
        lines.append("| **Release year** | " + " | ".join(v["year"] or "N/A" for v in items) + " |")
        lines.append("| **Fresh yield (t/ha)** | " + " | ".join(f"`{v['yield_str']}`" for v in items) + " |")
        lines.append("| **Starch (%)** | " + " | ".join(f"`{v['starch_str']}%`" for v in items) + " |")
        lines.append("| **Origin** | " + " | ".join(v["origin_en"][:90] for v in items) + " |")
        lines.append("\n**Summary:**")
        for v in items:
            lines.append(f"- **{v['name_en']}:** {v['characteristics_en'].splitlines()[0]}")
        return "\n".join(lines)

    def _format_variety_ranking(self, query: str, is_vi: bool) -> str | None:
        plain = strip_accents(query).lower()
        candidates = list(self._varieties)
        if not candidates:
            return None

        title_vi, title_en = "Các giống sắn tiêu biểu tại Cassava Hub", "Recommended Cassava Varieties"
        if any(k in plain for k in ("kham", "cmd", "slcmv", "mosaic", "tay ninh", "dong nam bo")):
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
            lines.append("\n*Bạn có thể hỏi chi tiết hoặc số liệu khảo nghiệm của từng giống (ví dụ: \"Số liệu khảo nghiệm KM 94\").*")
            return "\n".join(lines)

        lines = [f"### {title_en}\n"]
        lines.append("| Variety | Yield (t/ha) | Starch (%) | Year |")
        lines.append("|---|---:|---:|---:|")
        for v in top:
            lines.append(f"| **{v['name_en']}** | `{v['yield_str']}` | `{v['starch_str']}%` | {v['year']} |")
        return "\n".join(lines)

    def _format_disease(self, d: dict[str, Any], is_vi: bool, aspect: str | None = None) -> str:
        safety_vi = (
            "\n\n*Lưu ý an toàn BVTV: Chỉ dùng hoạt chất được phép sử dụng trên cây sắn tại Việt Nam "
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
                    f"- **Đường lây cần cắt đứt:** {d['epidemiology_vi']}{safety_vi}"
                )
            if aspect == "symptoms":
                return (
                    f"### Triệu chứng nhận diện **{d['name_vi']}** (*{d['scientific_name']}*)\n\n"
                    f"**Dấu hiệu đặc trưng:** {d['symptoms_vi']}\n\n"
                    f"- **Tác nhân:** {d['pathogen_vi']} ({d['category_vi']})\n"
                    f"- **Xử lý nhanh:** {d['management_vi']}"
                )
            if aspect == "cause":
                return (
                    f"### Nguyên nhân gây **{d['name_vi']}** (*{d['scientific_name']}*)\n\n"
                    f"- **Nhóm tác nhân:** {d['category_vi']}\n"
                    f"- **Tác nhân gây hại:** {d['pathogen_vi']}\n"
                    f"- **Cơ chế lây lan:** {d['epidemiology_vi']}"
                )
            if aspect == "spread":
                return (
                    f"### Con đường lây lan của **{d['name_vi']}** (*{d['scientific_name']}*)\n\n"
                    f"**Dịch tễ & truyền bệnh:** {d['epidemiology_vi']}\n\n"
                    f"- **Cách ngăn chặn:** {d['management_vi']}"
                )
        elif aspect and not is_vi:
            if aspect == "management":
                return f"### Managing **{d['name_en']}** (*{d['scientific_name']}*)\n\n**Core IPM:** {d['management_en']}\n\n- **Pathogen:** {d['pathogen_en']}{safety_en}"
            if aspect == "symptoms":
                return f"### Symptoms of **{d['name_en']}** (*{d['scientific_name']}*)\n\n**Key signs:** {d['symptoms_en']}\n\n- **Pathogen:** {d['pathogen_en']}"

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

    def _format_gene_family(self, fam: dict[str, Any], is_vi: bool) -> str:
        samples = fam.get("samples", [])
        if is_vi:
            lines = [
                f"### {fam['title_vi']}\n",
                f"- **Số lượng locus trong CSDL *Manihot esculenta v8*:** **`{fam['count']:,}` gen**.\n",
                "**Một số gen đại diện (tra cứu FASTA / BLAST tại `/tra-cuu-gen`):**",
            ]
            for s in samples[:5]:
                lines.append(f"- **`{s['name']}`** (GeneID: `{s['uid']}`, NST: `{s['chromosome'] or 'N/A'}`): {s['description']}")
            return "\n".join(lines)
        lines = [
            f"### {fam['title_en']}\n",
            f"- **Indexed loci in *Manihot esculenta v8*:** **`{fam['count']:,}` genes**.\n",
            "**Representative loci:**",
        ]
        for s in samples[:5]:
            lines.append(f"- **`{s['name']}`** (GeneID: `{s['uid']}`, Chr: `{s['chromosome'] or 'N/A'}`): {s['description']}")
        return "\n".join(lines)

    def _format_chromosome(self, ch_info: dict[str, Any], is_vi: bool) -> str:
        c_num = ch_info["chromosome"]
        samples = ch_info.get("samples", [])
        if is_vi:
            lines = [
                f"### Nhiễm sắc thể số {c_num} (*Manihot esculenta v8*)\n",
                f"- **Tổng số gen được chú giải trên NST {c_num}:** **`{ch_info['gene_count']:,}` gen**.\n",
                "**Một số gen chức năng tiêu biểu trên NST này:**",
            ]
            for s in samples[:5]:
                lines.append(f"- **`{s['name']}`** (GeneID: `{s['uid']}`): {s['description']}")
            return "\n".join(lines)
        lines = [
            f"### Chromosome {c_num} (*Manihot esculenta v8*)\n",
            f"- **Annotated genes on Chromosome {c_num}:** **`{ch_info['gene_count']:,}` genes**.\n",
            "**Representative functional genes:**",
        ]
        for s in samples[:5]:
            lines.append(f"- **`{s['name']}`** (GeneID: `{s['uid']}`): {s['description']}")
        return "\n".join(lines)

    def _format_article(self, art: dict[str, Any], is_vi: bool) -> str:
        summary = art.get("summary") or ""
        if len(summary) > 480:
            summary = summary[:480].rsplit(" ", 1)[0] + "..."
        if is_vi:
            return (
                f"### Công bố Khoa học Liên quan\n\n"
                f"- **Tiêu đề:** **{art['title']}**\n"
                f"- **Tác giả:** {art.get('authors') or 'N/A'}\n"
                f"- **Tạp chí & Thời gian:** *{art.get('journal') or 'Peer-reviewed'}* ({art.get('published') or 'N/A'})\n"
                + (f"- **Tóm tắt học thuật (Abstract):** {summary}\n" if summary else "")
                + (f"- **DOI / Liên kết gốc:** {art['url']}" if art.get("url") else "")
            )
        return (
            f"### Peer-Reviewed Research Article\n\n"
            f"- **Title:** **{art['title']}**\n"
            f"- **Authors:** {art.get('authors') or 'N/A'}\n"
            f"- **Journal:** *{art.get('journal') or 'Peer-reviewed'}* ({art.get('published') or 'N/A'})\n"
            + (f"- **Abstract:** {summary}\n" if summary else "")
            + (f"- **URL:** {art['url']}" if art.get("url") else "")
        )

    def _format_genes(self, query: str, gene_hits: list[dict[str, Any]], is_vi: bool) -> str:
        if is_vi:
            lines = [f"### Kết quả tra cứu gen liên quan đến **\"{query}\"** (CSDL 36.299 gen *Manihot esculenta v8*)\n"]
            for g in gene_hits:
                lines.append(
                    f"- **{g.get('name') or g.get('uid')}** (GeneID: `{g.get('uid')}`, NST: `{g.get('chromosome') or 'N/A'}`): "
                    f"{g.get('description') or 'Gen mã hóa protein trên Manihot esculenta.'}"
                )
            lines.append("\n*Mở **Tra cứu Gen** (`/tra-cuu-gen`) để tải FASTA, chạy **Local BLAST** và **Thiết kế mồi PCR**.*")
            return "\n".join(lines)
        lines = [f"### Local Gene Matches for **\"{query}\"** (36,299 *Manihot esculenta v8* genes)\n"]
        for g in gene_hits:
            lines.append(
                f"- **{g.get('name') or g.get('uid')}** (GeneID: `{g.get('uid')}`, Chr: `{g.get('chromosome') or 'N/A'}`): "
                f"{g.get('description') or 'Protein-coding gene in Manihot esculenta.'}"
            )
        return "\n".join(lines)

    def _suggestions_for(self, topic: str, is_vi: bool, entity: str = "") -> list[str]:
        if topic == "programming":
            return (
                [
                    "Viết code Python thiết kế mồi PCR & kiểm tra đặc hiệu trên hệ gen sắn",
                    "Pipeline chạy NCBI BLAST+ CLI và gọi API Local BLAST",
                    "Script Python scikit-learn chọn lọc hệ gen (Genomic Selection GBLUP)",
                ]
                if is_vi
                else [
                    "Write Python code for PCR primer design & specificity check",
                    "NCBI BLAST+ CLI and Cassava Hub Local BLAST Python script",
                    "Python scikit-learn Genomic Selection (RidgeCV) pipeline",
                ]
            )
        if topic == "variety":
            name = entity or "KM 94"
            peer = "HN 5" if "hn" not in name.lower() else "KM 94"
            return (
                [
                    f"So sánh {name} và {peer}",
                    f"Số liệu khảo nghiệm thực tế của {name}",
                    "Công thức cân Reimann tính nhanh chữ bột củ tươi",
                ]
                if is_vi
                else [
                    f"Compare {name} and {peer}",
                    "Which cassava varieties resist CMD?",
                    "Reimann balance formula for dry matter and starch",
                ]
            )
        if topic == "disease":
            return (
                [
                    "Giống sắn nào kháng bệnh khảm lá (CMD) tốt nhất?",
                    "Đấu tranh sinh học bằng ong ký sinh Anagyrus lopezi",
                    "Locus kháng bệnh CMD2 (MePOLD1) nằm trên NST nào?",
                ]
                if is_vi
                else [
                    "Which varieties resist Cassava Mosaic Disease?",
                    "Biological control with Anagyrus lopezi",
                    "Where is the CMD2 (MePOLD1) resistance locus?",
                ]
            )
        if topic == "gene":
            return (
                [
                    "Viết code Python Biopython tải FASTA và tính %GC cho MeGBSS1",
                    "Chỉnh sửa promoter MeSWEET10a kháng bệnh bạc lá CBB",
                    "Con đường sinh tổng hợp HCN (CYP79D1/D2 & UGT85K4/K5)",
                ]
                if is_vi
                else [
                    "Write Biopython script to fetch FASTA & GC% for MeGBSS1",
                    "MeSWEET10a promoter editing for CBB resistance",
                    "Cyanogenic glucoside pathway (CYP79D1/D2 & UGT85K4/K5)",
                ]
            )
        if topic == "agronomy":
            return (
                [
                    "Trồng 2 ha sắn cần bao nhiêu hom giống và phân bón NPK?",
                    "Tính chữ bột khi cân 5 kg củ ngoài không khí, 0.56 kg trong nước",
                    "Cơ chế chịu hạn và quang hợp trung gian C3-C4 của cây sắn",
                ]
                if is_vi
                else [
                    "How many stakes and NPK fertilizer are needed for 2 ha?",
                    "Reimann calculation for 5 kg in air and 0.56 kg in water",
                    "C3-C4 intermediate photosynthesis & drought mechanisms",
                ]
            )
        return (
            [
                "So sánh KM 94 và HN 5",
                "Viết code Python Biopython phân tích trình tự gen sắn",
                "Ngưỡng an toàn HCN của FAO/WHO và cách ủ chua lá sắn",
            ]
            if is_vi
            else [
                "Compare KM 94 and HN 5",
                "Write Python Biopython code for cassava FASTA analysis",
                "FAO/WHO HCN safety limit and cassava silage fermentation",
            ]
        )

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
        plain = strip_accents(f"{message} {text[:260]}").lower()

        if _CODE_PATTERN.search(plain) or "```" in text:
            return text, sources, self._suggestions_for("programming", is_vi), thinking
        if any(k in plain for k in ("giong san", "cassava variety", "so sanh", "khao nghiem")):
            matched_v = self._match_varieties(message or text[:120])
            entity = matched_v[0]["name"] if matched_v else ""
            return text, sources, self._suggestions_for("variety", is_vi, entity=entity), thinking
        if any(k in plain for k in ("benh", "kham la", "choi rong", "bac la", "thoi cu", "cmd", "cwbd", "cbb", "anagyrus", "disease")):
            return text, sources, self._suggestions_for("disease", is_vi), thinking
        if any(k in plain for k in ("gen ", "gene", "loc110", "gbss1", "cmd2", "sweet", "cyp79", "ugt85", "nhiem sac the", "chromosome")):
            return text, sources, self._suggestions_for("gene", is_vi), thinking
        if any(k in plain for k in ("bon phan", "thoi vu", "ppd", "chi xanh", "reimann", "ty trong", "sinh ly", "fertiliz", "planting")):
            return text, sources, self._suggestions_for("agronomy", is_vi), thinking
        return text, sources, self._suggestions_for("default", is_vi), thinking

    # --- Multi-Turn Memory Extraction ---
    def _extract_history_context(self, history: list[dict[str, str]] | None) -> str:
        if not history:
            return ""
        for msg in reversed(history):
            if msg.get("role") == "user" and msg.get("content", "").strip():
                return msg["content"].strip()
        return ""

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

        if has_image and not raw_query:
            log_step("Nhận diện ảnh tải lên → mở bảng đối chiếu chẩn đoán triệu chứng bệnh sắn.",
                     "Detected uploaded image → presenting visual disease diagnostic guide.")
            return self._image_guide(is_vi), []

        # 1. Multi-turn coreference & follow-up resolution
        effective_query = raw_query
        plain_raw = strip_accents(raw_query).lower()
        if history and raw_query and (len(raw_query.split()) <= 10 and _FOLLOWUP_PRONOUNS.search(plain_raw)):
            prior = self._extract_history_context(history)
            if prior:
                effective_query = f"{prior} {raw_query}"
                log_step(f"Liên kết bộ nhớ hội thoại từ lượt trước: \"{prior[:65]}\".",
                         f"Resolved conversational memory from prior turn: \"{prior[:65]}\".")

        # 2. Live Biophysical DNA Sequence Analyzer
        dna_ans = self._try_dna_analyzer(raw_query, is_vi, log_step)
        if dna_ans:
            return dna_ans, []

        # 3. Greeting / Help
        if not effective_query or _GREETING_PATTERN.match(strip_accents(effective_query).strip()):
            log_step("Phân loại ý định: `greeting` → giới thiệu mô hình ML nội bộ.",
                     "Classified intent: `greeting` → summarizing offline ML capabilities.")
            return self._welcome_message(is_vi), []

        plain_q = strip_accents(effective_query).lower()

        # 4. Interactive Reimann Specific Gravity & Hectare Input Calculators
        calc_ans = self._try_reimann_or_hectare_calculator(plain_q, effective_query, is_vi, log_step)
        if calc_ans:
            return calc_ans, []

        # 5. Softmax ML Intent Classification + Aspect Detection
        ml_intent, ml_conf = self.predict_intent(effective_query)
        aspect = _detect_aspect(plain_q)
        log_step(
            f"Bộ phân loại Softmax ML: `{ml_intent}` (độ tin cậy `{ml_conf * 100:.1f}%`)"
            + (f" · Khía cạnh trọng tâm: `{aspect}`." if aspect else "."),
            f"Softmax ML Intent: `{ml_intent}` (confidence `{ml_conf * 100:.1f}%`)"
            + (f" · Focus aspect: `{aspect}`." if aspect else "."),
        )

        # 6. Bioinformatics & Programming Code Synthesis Priority
        if _CODE_PATTERN.search(plain_q) or (ml_intent == "bioinfo_programming" and ml_conf >= 0.45):
            code_hits = self.retrieve(effective_query, limit=3, preferred_kinds={"curated"})
            for score, entry in code_hits:
                if entry["kind"] == "curated" and entry["payload"].get("category") == "programming" and score >= 0.13:
                    log_step(
                        f"Truy xuất mô-đun lập trình tin sinh học: \"{entry['title_vi']}\" (điểm RRF+LSA `{score:.2f}`).",
                        f"Retrieved bioinformatics code module: \"{entry['title_en']}\" (RRF+LSA score `{score:.2f}`).",
                    )
                    return entry["payload"]["content_vi" if is_vi else "content_en"], []

        # 7. Exact QA cache match (for verified post-sanitization answers)
        if raw_query and not has_image:
            cached = chat_cache.search_qa(raw_query, language)
            if cached:
                log_step("Khớp bộ nhớ đệm QA đã kiểm duyệt an toàn.", "Matched verified QA cache.")
                return cached["answer"], []

        # 8. Variety Comparison (2+ varieties)
        matched_varieties = self._match_varieties(effective_query)
        if len(matched_varieties) >= 2 and (_COMPARE_PATTERN.search(plain_q) or ml_intent == "variety_compare" or len(effective_query.split()) <= 10):
            names = ", ".join(v["name"] for v in matched_varieties[:4])
            log_step(f"Đối chiếu đa chiều các giống: {names}.", f"Comparing varieties: {names}.")
            return self._format_variety_comparison(matched_varieties, is_vi), []

        # 9. Agronomy / Physiology / Toxicology / Biocontrol / Post-harvest how-to priority
        if (_HOWTO_AGRONOMY_PATTERN.search(plain_q) or ml_intent in ("agronomy_howto", "postharvest_safety")) and not matched_varieties:
            kb_agro = self.retrieve(effective_query, limit=3, preferred_kinds={"curated"})
            for score, entry in kb_agro:
                if entry["kind"] == "curated" and score >= 0.15:
                    log_step(
                        f"Truy xuất chuyên đề khoa học (TF-IDF + 96-dim LSA + BM25): \"{entry['title_vi']}\" (điểm `{score:.2f}`).",
                        f"Hybrid TF-IDF + LSA + BM25 match: \"{entry['title_en']}\" (score `{score:.2f}`).",
                    )
                    return entry["payload"]["content_vi" if is_vi else "content_en"], []

        # 10. Variety Ranking / Regional Recommendation
        if (_VARIETY_RANK_PATTERN.search(plain_q) or (ml_intent == "variety_recommend" and ml_conf >= 0.50)) and not matched_varieties:
            if any(reg in plain_q for reg in ("vung", "mien bac", "tay nguyen", "mien trung", "son la", "gia lai")):
                reg_hits = self.retrieve(effective_query, limit=2, preferred_kinds={"curated"})
                for score, entry in reg_hits:
                    if entry["entity_id"] == "vietnam_regions_varieties" and score >= 0.15:
                        log_step("Khớp bản đồ phân vùng sinh thái giống sắn Việt Nam.", "Matched regional cultivar guide.")
                        return entry["payload"]["content_vi" if is_vi else "content_en"], []
            ranked = self._format_variety_ranking(effective_query, is_vi)
            if ranked:
                log_step("Sắp xếp & lọc trên tập dữ liệu 56 giống sắn đã chuẩn hóa.",
                         "Filtered & ranked 56 normalized cassava varieties.")
                return ranked, []

        # 11. Chromosome-specific queries (e.g., "Nhiễm sắc thể số 12 có bao nhiêu gen?")
        chr_match = re.search(r"\b(?:nhiem sac the|nst|chromosome|chr)\s*(?:so\s*)?(\d{1,2})\b", plain_q)
        if chr_match and not _GENE_CODE_PATTERN.search(effective_query):
            c_num = chr_match.group(1)
            chr_entry = self._docs.get(f"chromosome:{c_num}")
            if chr_entry:
                log_step(f"Tra cứu hồ sơ Nhiễm sắc thể số {c_num} từ 36.299 gen `M.esculenta_v8`.",
                         f"Retrieved Chromosome {c_num} profile from 36,299 `M.esculenta_v8` genes.")
                out = self._format_chromosome(chr_entry["payload"], is_vi)
                if c_num == "12":
                    cmd2 = self._docs.get("curated:genomics_cmd2_resistance")
                    if cmd2:
                        out += "\n\n" + cmd2["payload"]["content_vi" if is_vi else "content_en"]
                return out, []

        # 12. Direct Gene / Genomics Lookup (Live 36,299 genes + Curated Genomics + Families)
        gene_code_match = _GENE_CODE_PATTERN.search(effective_query)
        if gene_code_match or _GENE_TOPIC_PATTERN.search(plain_q) or (ml_intent == "gene_genomics" and ml_conf >= 0.50):
            parts: list[str] = []
            top_kb = self.retrieve(effective_query, limit=5, preferred_kinds={"curated", "gene_family", "genomics_ref"})
            curated_added = False
            for score, entry in top_kb:
                if entry["kind"] == "curated" and score >= 0.15:
                    parts.append(entry["payload"]["content_vi" if is_vi else "content_en"])
                    curated_added = True
                    break
            if not curated_added and gene_code_match:
                code_l = gene_code_match.group(0).lower()
                for entry in self._docs.values():
                    if entry["kind"] == "curated" and code_l in entry["payload"].get("keywords", "").lower():
                        parts.append(entry["payload"]["content_vi" if is_vi else "content_en"])
                        curated_added = True
                        break
            for score, entry in top_kb:
                if entry["kind"] == "gene_family" and score >= 0.17:
                    parts.append(self._format_gene_family(entry["payload"], is_vi))
                    break

            search_term = gene_code_match.group(0) if gene_code_match else effective_query
            gene_hits = gene_cache.search_local_genes(search_term, limit=5)
            if not gene_hits and search_term != effective_query:
                gene_hits = gene_cache.search_local_genes(effective_query, limit=5)
            if gene_hits:
                log_step(f"Truy vấn trực tiếp `gene_cache.db` → khớp {len(gene_hits)} locus gen sắn.",
                         f"Queried `gene_cache.db` → matched {len(gene_hits)} cassava gene loci.")
                parts.append(self._format_genes(search_term, gene_hits, is_vi))

            grefs = [e["payload"] for s, e in top_kb if e["kind"] == "genomics_ref" and s >= 0.20]
            if grefs:
                ref_heading = "**Công trình tham chiếu hệ gen liên quan:**" if is_vi else "**Related genomics references:**"
                ref_lines = [ref_heading]
                for ref in grefs[:2]:
                    ref_lines.append(f"- *{ref['title']}* ({ref['source']}): {ref['note_vi' if is_vi else 'note_en']}")
                parts.append("\n".join(ref_lines))

            if parts:
                return "\n\n".join(parts), []

        # 13. Single Variety or Disease Focused Q&A (with RapidFuzz typo tolerance)
        matched_diseases = self._match_diseases(effective_query)
        if not matched_varieties and not matched_diseases:
            fuzzy_v = self._fuzzy_variety_match(effective_query)
            if fuzzy_v:
                matched_varieties = [fuzzy_v]
        if matched_varieties and not matched_diseases:
            log_step(f"Khớp thực thể giống **{matched_varieties[0]['name']}** (kèm dữ liệu khảo nghiệm thực địa).",
                     f"Matched variety **{matched_varieties[0]['name_en']}** (with field trial evidence).")
            return self._format_variety(matched_varieties[0], is_vi, aspect=aspect), []
        if matched_diseases and not matched_varieties:
            log_step(f"Chẩn đoán sâu bệnh **{matched_diseases[0]['name_vi']}** & đối chiếu quy chuẩn an toàn IPM.",
                     f"Diagnosed **{matched_diseases[0]['name_en']}** & verified IPM safety guardrails.")
            out = self._format_disease(matched_diseases[0], is_vi, aspect=aspect)
            if has_image:
                out += (
                    "\n\n*Lưu ý: Chẩn đoán kết hợp mô tả triệu chứng với Cẩm nang bệnh hại nội bộ (100% Local AI).*"
                    if is_vi
                    else "\n\n*Note: Diagnosis combines symptom cues with the local disease handbook (100% offline Local AI).*"
                )
            return out, []
        if matched_varieties and matched_diseases:
            log_step(f"Phân tích chéo giống **{matched_varieties[0]['name']}** và bệnh **{matched_diseases[0]['name_vi']}**.",
                     f"Cross-analyzing variety **{matched_varieties[0]['name_en']}** and **{matched_diseases[0]['name_en']}**.")
            return (
                self._format_variety(matched_varieties[0], is_vi, aspect=aspect)
                + "\n\n---\n\n"
                + self._format_disease(matched_diseases[0], is_vi, aspect=aspect)
            ), []

        # 14. Triple-Signal Hybrid Retrieval (TF-IDF + 96-dim SVD LSA + BM25) with MMR Diversity
        preferred = {"article", "publication", "chapter"} if ml_intent == "literature_news" else None
        kb_hits = self.retrieve(effective_query, limit=4, preferred_kinds=preferred)
        pdf_hits = document_search.search(effective_query, limit=3)

        sources: list[dict[str, Any]] = []
        sections: list[str] = []

        if kb_hits:
            top_score, top_entry = kb_hits[0]
            log_step(
                f"Xếp hạng hợp nhất RRF + LSA ngữ nghĩa + MMR trên `{len(self._doc_ids)}` tài liệu → khớp \"{top_entry['title_vi'][:70]}\" (điểm `{top_score:.2f}`).",
                f"Triple-signal RRF + LSA + MMR over `{len(self._doc_ids)}` docs → top hit \"{top_entry['title_en'][:70]}\" (score `{top_score:.2f}`).",
            )
            sections.append(self._render_entry(top_entry, is_vi, aspect))

            # MMR secondary synthesis: if 2nd hit is a complementary knowledge type with strong score, synthesize both!
            if len(kb_hits) > 1:
                sec_score, sec_entry = kb_hits[1]
                if sec_entry["kind"] != top_entry["kind"] and sec_score >= max(0.24, top_score * 0.72) and sec_entry["kind"] in ("curated", "article", "gene_family"):
                    sections.append(self._render_entry(sec_entry, is_vi, aspect))
                else:
                    related = [
                        f"- **{e['title_vi' if is_vi else 'title_en']}**"
                        for sc, e in kb_hits[1:4]
                        if sc >= max(0.20, top_score * 0.62)
                    ]
                    if related:
                        heading = "**Tài liệu & chủ đề liên quan trong CSDL nội bộ:**" if is_vi else "**Related entries in local knowledge base:**"
                        sections.append(heading + "\n" + "\n".join(related))

        if pdf_hits:
            pdf_lines = ["### Trích dẫn nguyên văn từ Thư viện PDF" if is_vi else "### Verbatim Passages from PDF Library"]
            for n, hit in enumerate(pdf_hits, 1):
                excerpt = hit["text"] if len(hit["text"]) <= 360 else hit["text"][:360].rsplit(" ", 1)[0] + "..."
                pdf_lines.append(f"{n}. \"{excerpt}\" [{n}]")
                sources.append({
                    "n": n, "file_id": hit["file_id"], "title": hit["title"], "year": hit["year"], "page": hit["page"],
                })
            sections.append("\n".join(pdf_lines))

        if not sections:
            gene_hits = gene_cache.search_local_genes(effective_query, limit=4)
            if gene_hits:
                return self._format_genes(effective_query, gene_hits, is_vi), []

        if sections:
            return "\n\n".join(sections), sources

        if has_image:
            return self._image_guide(is_vi), []

        return self._welcome_message(is_vi, not_found_query=raw_query), []

    def _render_entry(self, entry: dict[str, Any], is_vi: bool, aspect: str | None = None) -> str:
        kind = entry["kind"]
        payload = entry["payload"]
        if kind == "curated":
            return payload["content_vi" if is_vi else "content_en"]
        if kind == "disease":
            return self._format_disease(payload, is_vi, aspect=aspect)
        if kind == "variety":
            return self._format_variety(payload, is_vi, aspect=aspect)
        if kind == "gene_family":
            return self._format_gene_family(payload, is_vi)
        if kind == "chromosome":
            return self._format_chromosome(payload, is_vi)
        if kind == "article":
            return self._format_article(payload, is_vi)
        if kind == "genomics_ref":
            note = payload["note_vi" if is_vi else "note_en"]
            return f"### {payload['title']}\n\n- **Nguồn:** {payload['source']}\n- **Tóm tắt:** {note}"
        if kind == "chapter":
            parent = payload["pub_title_vi" if is_vi else "pub_title_en"]
            meta = ", ".join(str(x) for x in [payload.get("authors"), payload.get("year")] if x)
            if is_vi:
                return (
                    f"### Chương / Bài báo trong Thư viện Cassava Hub\n\n"
                    f"- **Tiêu đề:** **{payload['title']}**\n"
                    f"- **Ấn phẩm:** *{parent}* ({meta or 'N/A'})\n"
                    + (f"- **Chuyên mục:** {payload['section']}\n" if payload.get("section") else "")
                    + "\n*Đọc toàn văn tại mục **Tài liệu** (`/tai-lieu`).*"
                )
            return f"### Related Library Paper\n\n- **Title:** **{payload['title']}**\n- **In:** *{parent}* ({meta or 'N/A'})"
        if kind == "publication":
            title = payload["title_vi" if is_vi else "title_en"]
            meta = ", ".join(str(x) for x in [payload.get("authors"), payload.get("year")] if x)
            preview = payload.get("parts_preview", "")
            if is_vi:
                return (
                    f"### Ấn phẩm Thư viện Cassava Hub\n\n- **{title}** ({meta or 'N/A'})\n"
                    + (f"- **Các chương tiêu biểu:** {preview}\n" if preview else "")
                    + "\n*Mở `/tai-lieu` để xem chi tiết.*"
                )
            return f"### Library Publication\n\n- **{title}** ({meta or 'N/A'})"
        return entry["title_vi" if is_vi else "title_en"]

    def _image_guide(self, is_vi: bool) -> str:
        if is_vi:
            return (
                "### Chẩn đoán Triệu chứng Bệnh Sắn (Local AI — Không phụ thuộc API ngoài)\n\n"
                "Hãy mô tả thêm dấu hiệu trên lá, thân hoặc củ để mô hình chẩn đoán chính xác nhất:\n\n"
                "1. **Khảm lá sắn (CMD - *SLCMV*):** Mảng vàng–xanh xen kẽ, lá xoăn biến dạng, lùn còi. Môi giới: bọ phấn trắng (*Bemisia tabaci*). Giống kháng: **HN1, HN3, HN5, KM505**.\n"
                "2. **Chổi rồng (CWBD - nấm *Ceratobasidium theobromae*):** Đọt mọc chồi nách dày như chổi, lóng cực ngắn, mạch dẫn hóa nâu.\n"
                "3. **Bạc lá vi khuẩn (CBB - *Xanthomonas*):** Đốm góc cạnh thấm nước như giọt dầu, ứa dịch nhựa vàng, chết ngược ngọn.\n"
                "4. **Thối củ (*Phytophthora / Fusarium / Lasiodiplodia*):** Củ mềm nhũn có mùi chua hoặc thối khô đen ở đất bí nước."
            )
        return (
            "### Visual Symptom Guide (100% Offline Local AI)\n\n"
            "Describe leaf, stem, or root symptoms for targeted diagnosis: **CMD** (mosaic/curling), **Witches' Broom** (*Ceratobasidium theobromae* shoot proliferation), **Bacterial Blight** (water-soaked angular spots + gum), or **Root Rot** (*Phytophthora / Lasiodiplodia*)."
        )

    def _welcome_message(self, is_vi: bool, not_found_query: str = "") -> str:
        st = self.stats()
        if is_vi:
            prefix = f"Mình chưa tìm thấy bản ghi khớp trực tiếp với **\"{not_found_query}\"**.\n\n" if not_found_query else ""
            return (
                f"{prefix}### Trợ lý AI Khoa học Cassava Hub (Mô hình ML Nội bộ v3 — 100% Không cần API)\n\n"
                f"Đã huấn luyện trên **`{st.get('total_documents', 520)}` tài liệu khoa học đã làm sạch** "
                f"(**`{st.get('varieties', 56)}` giống sắn** kèm số liệu khảo nghiệm thực địa, **`{st.get('diseases', 20)}` sâu bệnh hại**, "
                f"**`{st.get('research_articles', 96)}` công bố PubMed/EuropePMC**, **`{st.get('chapters', 225)}` chương sách**, "
                f"**`{st.get('vocabulary_size', 25000):,}` đặc trưng từ vựng/n-gram**, không gian ngữ nghĩa **96 chiều SVD-LSA** & **36.299 gen *Manihot esculenta v8***):\n\n"
                "- **Nông học & Tính toán trực tiếp:** *\"Cân 5 kg củ ngoài không khí, 0.56 kg trong nước thì chữ bột bao nhiêu?\"*, *\"Trồng 2.5 ha sắn cần bao nhiêu hom và phân NPK?\"*\n"
                "- **Giống & Khảo nghiệm:** *\"So sánh KM 94 và HN 5\"*, *\"Số liệu khảo nghiệm thực tế của KM 140\"*\n"
                "- **Bệnh hại & Đấu tranh sinh học:** *\"Ong ký sinh Anagyrus lopezi diệt rệp sáp thế nào?\"*, *\"Ngưỡng an toàn HCN của FAO/WHO\"*\n"
                "- **Hệ gen & Lập trình Tin sinh học:** *\"Viết code Python Biopython tải FASTA và tính %GC cho MeGBSS1\"*, *\"Phân tích trình tự GGTGATGTTCTTGGAGGACTCCCCCCTGCC\"*"
            )
        prefix = f"No direct record matched **\"{not_found_query}\"**.\n\n" if not_found_query else ""
        return (
            f"{prefix}### Cassava Hub Scientific Local AI (ML Hybrid v3 — 100% Offline)\n\n"
            f"Trained on **`{st.get('total_documents', 520)}` cleaned scientific records** with **96-dim SVD-LSA semantic vectors**, "
            f"**Softmax Intent Classification**, **RRF/MMR ranking**, and live access to **36,299 *Manihot esculenta v8* genes**."
        )


local_ai = LocalCassavaAI()
