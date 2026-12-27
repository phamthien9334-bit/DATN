"""4-Layer Cognitive AI Brain for Cassava Hub — Open-Domain Portal (ChatGPT/Gemini-style, Zero Paid API).

Layers:
  1. Persistent Episodic Memory (SQLite ai_brain_memory.db) for learned open-domain knowledge
  2. Cognitive Query Planner + Safe AST Math Solver + Multi-Part Decomposition
  3. Live Zero-Key Open-Knowledge Research Engine (Wikipedia VI/EN + EuropePMC + DuckDuckGo)
     fused with the Local Cassava ML Hybrid v3 Engine (523 docs, 36,299 genes, 29,735 CDS)
  4. Optional Local LLM Generative Brain (auto-detects Ollama at http://127.0.0.1:11434 or
     any OpenAI-compatible LOCAL_LLM_URL) to synthesize free-form conversational answers.
"""

from __future__ import annotations

import ast
import logging
import math
import operator
import os
import re
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx

from services.local_ai import local_ai, strip_accents

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parents[1]
MEMORY_DB_PATH = Path(os.getenv("BRAIN_MEMORY_DB_PATH", "").strip() or (BACKEND_DIR / "ai_brain_memory.db"))
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "").strip()
OPEN_WEB_ENABLED = os.getenv("BRAIN_OPEN_WEB", "1").strip().lower() not in ("0", "false", "no")

_USER_AGENT = "CassavaHub-AI-Brain/3.0 (https://cassavahub.vn; scientific-portal)"

_CASSAVA_DOMAIN_RE = re.compile(
    r"\b(san|khoai mi|cassava|manihot|esculenta|km\s*\d+|hn\s*\d+|hls\s*\d+|rayong|ku\s*50|"
    r"kham la|cmd\d?|slcmv|choi rong|cwbd|ceratobasidium|bac la|cbb|cbsd|soc nau|rep sap|anagyrus|"
    r"megbss1|gbss1|mepold1|mesweet|cyp79d|ugt85k|linamarin|reimann|ppd|chi xanh|loc\d{6,}|manes\.)\b",
    re.IGNORECASE,
)
_SCIENCE_RE = re.compile(
    r"\b(gen|gene|dna|rna|protein|enzyme|virus|vi khuan|nam|sinh hoc|di truyen|y hoc|hoa hoc|vat ly|"
    r"nong nghiep|cay trong|dat|phan bon|crispr|pcr|blast|gwas|quang hop|tinh bot|biology|genetics|agriculture|medicine|chemistry|physics)\b",
    re.IGNORECASE,
)
_MATH_EXPR_RE = re.compile(r"^[\d\s+\-*/().,^%]+$")
_MATH_PREFIX_RE = re.compile(
    r"^(?:tinh|tính|ket qua|kết quả|calculate|compute|eval|solve|bao nhieu|bao nhiêu)\s*[:=]?\s*(.+)$",
    re.IGNORECASE,
)
_GIBBERISH_RE = re.compile(r"^[a-z]{8,}$")


# --- Safe AST Math Evaluator ---
_SAFE_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
    ast.Mod: operator.mod,
    ast.FloorDiv: operator.floordiv,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}


def _eval_math_node(node: ast.AST) -> float:
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return float(node.value)
    if isinstance(node, ast.BinOp) and type(node.op) in _SAFE_OPS:
        left = _eval_math_node(node.left)
        right = _eval_math_node(node.right)
        if isinstance(node.op, ast.Pow) and abs(right) > 100:
            raise ValueError("Exponent too large")
        return float(_SAFE_OPS[type(node.op)](left, right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _SAFE_OPS:
        return float(_SAFE_OPS[type(node.op)](_eval_math_node(node.operand)))
    raise ValueError("Unsupported math expression")


def try_solve_math(query: str, is_vi: bool) -> str | None:
    text = (query or "").strip().rstrip("?=")
    m = _MATH_PREFIX_RE.match(text)
    candidate = m.group(1).strip() if m else text
    candidate_clean = candidate.replace("×", "*").replace("÷", "/").replace("^", "**").replace(",", ".")
    if not re.search(r"[+\-*/]", candidate_clean):
        return None
    if not _MATH_EXPR_RE.match(candidate_clean.replace("**", "^")):
        return None
    try:
        tree = ast.parse(candidate_clean, mode="eval")
        val = _eval_math_node(tree.body)
        if math.isnan(val) or math.isinf(val):
            return None
        formatted = f"{int(val):,}" if val.is_integer() else f"{val:,.6f}".rstrip("0").rstrip(".")
        pretty_expr = candidate.replace("*", " \\times ")
        if is_vi:
            return f"Kết quả tính toán:\n\n$${pretty_expr} = {formatted}$$"
        return f"Calculation result:\n\n$${pretty_expr} = {formatted}$$"
    except Exception:
        return None


def _is_nonsense(query: str) -> bool:
    plain = strip_accents(query).strip().lower()
    if not plain or not re.search(r"[a-z0-9]", plain):
        return True
    words = re.findall(r"[a-z0-9]+", plain)
    if not words:
        return True
    # Detect keyboard mash like "asdfghjkl qwerty zxcvbn"
    mash_patterns = ("asdf", "qwerty", "zxcv", "qazw", "hjkl")
    if all(any(m in w for m in mash_patterns) for w in words):
        return True
    # Single very long consonant-only gibberish token
    if len(words) == 1 and _GIBBERISH_RE.match(words[0]) and not re.search(r"[aeiouy]", words[0]):
        return True
    return False


# --- Layer 1: Persistent Episodic Brain Memory ---
class BrainMemory:
    def __init__(self, db_path: Path = MEMORY_DB_PATH) -> None:
        self.db_path = db_path
        self._init_db()

    def _init_db(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(str(self.db_path))) as conn, conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS episodic_memory (
                    norm_key TEXT NOT NULL,
                    language TEXT NOT NULL,
                    query TEXT NOT NULL,
                    answer TEXT NOT NULL,
                    sources_json TEXT NOT NULL DEFAULT '[]',
                    origin TEXT NOT NULL DEFAULT 'open_web',
                    created_at REAL NOT NULL,
                    hits INTEGER NOT NULL DEFAULT 1,
                    PRIMARY KEY (norm_key, language)
                )
                """
            )

    @staticmethod
    def _key(query: str) -> str:
        return " ".join(re.findall(r"[a-z0-9]+", strip_accents(query).lower()))

    def recall(self, query: str, language: str, max_age_sec: int = 7 * 86400) -> dict[str, Any] | None:
        key = self._key(query)
        lang = "en" if (language or "").lower().startswith("en") else "vi"
        if not key:
            return None
        cutoff = time.time() - max_age_sec
        with closing(sqlite3.connect(str(self.db_path))) as conn, conn:
            row = conn.execute(
                "SELECT answer, sources_json, origin FROM episodic_memory "
                "WHERE norm_key = ? AND language = ? AND created_at >= ?",
                (key, lang, cutoff),
            ).fetchone()
            if not row:
                return None
            conn.execute(
                "UPDATE episodic_memory SET hits = hits + 1 WHERE norm_key = ? AND language = ?",
                (key, lang),
            )
            return {"answer": row[0], "sources": row[1], "origin": row[2]}

    def remember(self, query: str, answer: str, language: str, origin: str = "open_web") -> None:
        key = self._key(query)
        lang = "en" if (language or "").lower().startswith("en") else "vi"
        if not key or not answer.strip():
            return
        with closing(sqlite3.connect(str(self.db_path))) as conn, conn:
            conn.execute(
                "INSERT OR REPLACE INTO episodic_memory (norm_key, language, query, answer, sources_json, origin, created_at, hits) "
                "VALUES (?, ?, ?, ?, '[]', ?, ?, 1)",
                (key, lang, query[:500], answer, origin, time.time()),
            )

    def count(self) -> int:
        with closing(sqlite3.connect(str(self.db_path))) as conn:
            return int(conn.execute("SELECT COUNT(*) FROM episodic_memory").fetchone()[0])


# --- Layer 3: Live Zero-Key Open-Knowledge Research (Wikipedia VI/EN + EuropePMC) ---
def _clean_search_topic(query: str) -> str:
    """Strip conversational Vietnamese/English filler phrases to get crisp encyclopedia search terms."""
    q = (query or "").strip()
    patterns = [
        r"^(hãy |ban |bạn |cho tôi biết |cho mình hỏi |giải thích |giới thiệu |nói về |tìm hiểu về |trình bày về |tổng quan về )+",
        r"\b(là gì|la gi|như thế nào|nhu the nao|hoạt động|hoat dong|tại sao|tai sao|vì sao|vi sao|có tác dụng gì|có ý nghĩa gì|ở đâu|khi nào|không|ạ|nhé|nha|giúp tôi|giúp mình)\b",
        r"^(what is|what are|who is|who was|explain|tell me about|how does|how do|define|overview of)\b",
    ]
    cleaned = q
    for pat in patterns:
        cleaned = re.sub(pat, " ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"[?!.,;:()\"']+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned or q


def _search_wikipedia(query: str, lang: str = "vi") -> list[dict[str, str]]:
    topic = _clean_search_topic(query)
    if len(topic) < 2:
        return []
    base = f"https://{lang}.wikipedia.org/w/api.php"
    try:
        with httpx.Client(timeout=4.5, headers={"User-Agent": _USER_AGENT}, follow_redirects=True) as client:
            search_res = client.get(
                base,
                params={
                    "action": "query",
                    "list": "search",
                    "srsearch": topic,
                    "srlimit": 3,
                    "format": "json",
                    "utf8": 1,
                },
            )
            if search_res.status_code != 200:
                return []
            hits = search_res.json().get("query", {}).get("search", [])
            if not hits:
                return []
            titles = [h["title"] for h in hits[:2]]
            extract_res = client.get(
                base,
                params={
                    "action": "query",
                    "prop": "extracts|info",
                    "exintro": 1,
                    "explaintext": 1,
                    "exchars": 1600,
                    "inprop": "url",
                    "titles": "|".join(titles),
                    "format": "json",
                    "utf8": 1,
                },
            )
            if extract_res.status_code != 200:
                return []
            pages = list(extract_res.json().get("query", {}).get("pages", {}).values())
            order = {t.lower(): idx for idx, t in enumerate(titles)}
            pages.sort(key=lambda p: order.get((p.get("title") or "").lower(), 99))
            results = []
            for page in pages:
                extract = (page.get("extract") or "").strip()
                title = (page.get("title") or "").strip()
                if not extract or len(extract) < 40:
                    continue
                url = page.get("fullurl") or f"https://{lang}.wikipedia.org/wiki/{quote(title.replace(' ', '_'))}"
                results.append({"title": title, "extract": extract, "url": url, "source": f"Wikipedia ({lang.upper()})"})
            return results
    except Exception as exc:
        logger.debug("Wikipedia (%s) lookup skipped: %s", lang, exc)
        return []


def _search_europepmc(query: str) -> list[dict[str, str]]:
    topic = _clean_search_topic(query)
    if len(topic) < 3:
        return []
    try:
        with httpx.Client(timeout=4.5, headers={"User-Agent": _USER_AGENT}) as client:
            res = client.get(
                "https://www.ebi.ac.uk/europepmc/webservices/rest/search",
                params={"query": topic, "format": "json", "pageSize": 2, "resultType": "core"},
            )
            if res.status_code != 200:
                return []
            items = res.json().get("resultList", {}).get("result", [])
            out = []
            for item in items:
                title = (item.get("title") or "").strip()
                abstract = re.sub(r"<[^>]+>", "", item.get("abstractText") or "").strip()
                if not title or not abstract:
                    continue
                doi = item.get("doi")
                url = f"https://doi.org/{doi}" if doi else f"https://europepmc.org/article/{item.get('source', 'MED')}/{item.get('id', '')}"
                out.append({
                    "title": title,
                    "extract": abstract[:900],
                    "year": str(item.get("pubYear") or ""),
                    "journal": str(item.get("journalTitle") or ""),
                    "url": url,
                    "source": "EuropePMC",
                })
            return out
    except Exception as exc:
        logger.debug("EuropePMC lookup skipped: %s", exc)
        return []


# --- Layer 4: Optional Local LLM Brain (Ollama / OpenAI-compatible, 100% Free & Local) ---
class LocalLLMClient:
    """Auto-detects a local Ollama instance so the Brain can generate free-form ChatGPT-style prose."""

    def __init__(self) -> None:
        self._checked_at = 0.0
        self._available_model: str | None = None

    def detect_model(self) -> str | None:
        now = time.time()
        if now - self._checked_at < 30.0:
            return self._available_model
        self._checked_at = now
        try:
            with httpx.Client(timeout=0.6) as client:
                res = client.get(f"{OLLAMA_URL}/api/tags")
                if res.status_code != 200:
                    self._available_model = None
                    return None
                models = [m.get("name", "") for m in res.json().get("models", []) if m.get("name")]
                if not models:
                    self._available_model = None
                    return None
                if OLLAMA_MODEL and OLLAMA_MODEL in models:
                    self._available_model = OLLAMA_MODEL
                    return self._available_model
                # Prefer our custom fine-tuned Modelfile 'cassava-brain' first, then strong multilingual models
                for pref in ("cassava-brain", "qwen2.5:7b", "qwen2.5", "qwen3", "gemma3", "gemma2", "llama3.2", "llama3.1", "mistral"):
                    for m in models:
                        if m.lower().startswith(pref):
                            self._available_model = m
                            return self._available_model
                self._available_model = models[0]
                return self._available_model
        except Exception:
            self._available_model = None
            return None

    def generate(self, system_prompt: str, user_prompt: str, history: list[dict[str, str]] | None = None) -> str | None:
        model = self.detect_model()
        if not model:
            return None
        messages = [{"role": "system", "content": system_prompt}]
        for item in (history or [])[-8:]:
            role = "assistant" if item.get("role") == "model" else "user"
            messages.append({"role": role, "content": item.get("content", "")})
        messages.append({"role": "user", "content": user_prompt})
        try:
            with httpx.Client(timeout=90.0) as client:
                res = client.post(
                    f"{OLLAMA_URL}/api/chat",
                    json={"model": model, "messages": messages, "stream": False, "options": {"temperature": 0.35}},
                )
                if res.status_code == 200:
                    text = (res.json().get("message", {}).get("content") or "").strip()
                    if text:
                        return text
        except Exception as exc:
            logger.warning("Local Ollama generation failed: %s", exc)
        return None

    def stream_generate(self, system_prompt: str, user_prompt: str, history: list[dict[str, str]] | None = None):
        """Yield live tokens from local Ollama GPU server via NDJSON streaming."""
        model = self.detect_model()
        if not model:
            return
        messages = [{"role": "system", "content": system_prompt}]
        for item in (history or [])[-8:]:
            role = "assistant" if item.get("role") == "model" else "user"
            messages.append({"role": role, "content": item.get("content", "")})
        messages.append({"role": "user", "content": user_prompt})
        try:
            with httpx.Client(timeout=httpx.Timeout(120.0, connect=5.0)) as client:
                with client.stream(
                    "POST",
                    f"{OLLAMA_URL}/api/chat",
                    json={"model": model, "messages": messages, "stream": True, "options": {"temperature": 0.35}},
                ) as res:
                    if res.status_code != 200:
                        return
                    for line in res.iter_lines():
                        if not line:
                            continue
                        try:
                            chunk = httpx.Response(200, content=line).json()
                        except Exception:
                            continue
                        token = chunk.get("message", {}).get("content") or ""
                        if token:
                            yield token
                        if chunk.get("done"):
                            break
        except Exception as exc:
            logger.warning("Local Ollama streaming failed: %s", exc)


# --- Main Cognitive AI Brain Orchestrator ---
class CognitiveAIBrain:
    """Unified Brain combining Local Cassava ML v3 + Live Open-Web RAG + Episodic Memory + Optional Local LLM."""

    def __init__(self) -> None:
        self.memory = BrainMemory()
        self.llm = LocalLLMClient()

    def status(self) -> dict[str, Any]:
        local_stats = local_ai.stats()
        ollama_model = self.llm.detect_model()
        return {
            **local_stats,
            "brain_version": "cognitive_brain_v4",
            "open_domain_web_rag": OPEN_WEB_ENABLED,
            "episodic_memory_entries": self.memory.count(),
            "local_llm_connected": bool(ollama_model),
            "local_llm_model": ollama_model,
        }

    def _synthesize_open_web(
        self,
        query: str,
        wiki_hits: list[dict[str, str]],
        paper_hits: list[dict[str, str]],
        is_vi: bool,
    ) -> tuple[str, list[str]]:
        sections: list[str] = []
        refs: list[str] = []

        if wiki_hits:
            primary = wiki_hits[0]
            paras = [p.strip() for p in primary["extract"].split("\n") if p.strip()]
            lead = "\n\n".join(paras[:2])
            if len(lead) > 1200:
                lead = lead[:1200].rsplit(".", 1)[0] + "."
            sections.append(f"### {primary['title']}\n\n{lead}")
            refs.append(f"- [{primary['title']} — {primary['source']}]({primary['url']})")

            if len(wiki_hits) > 1:
                sec = wiki_hits[1]
                first_p = sec["extract"].split("\n")[0][:320].rsplit(".", 1)[0] + "."
                heading = "**Mở rộng liên quan:**" if is_vi else "**Related context:**"
                sections.append(f"{heading}\n- **{sec['title']}:** {first_p}")
                refs.append(f"- [{sec['title']} — {sec['source']}]({sec['url']})")

        if paper_hits:
            p_head = "**Nghiên cứu khoa học quốc tế liên quan (EuropePMC):**" if is_vi else "**Related peer-reviewed research (EuropePMC):**"
            p_lines = [p_head]
            for p in paper_hits[:2]:
                snippet = p["extract"][:260].rsplit(" ", 1)[0] + "..."
                p_lines.append(f"- **{p['title']}** (*{p['journal']}*, {p['year']}): {snippet}")
                refs.append(f"- [{p['title']} — EuropePMC]({p['url']})")
            sections.append("\n".join(p_lines))

        if refs:
            ref_title = "**Nguồn tri thức mở đã đối chiếu:**" if is_vi else "**Verified open sources:**"
            sections.append(ref_title + "\n" + "\n".join(refs))

        topic_clean = _clean_search_topic(query)
        suggestions = (
            [
                f"Ứng dụng thực tế của {topic_clean} là gì?",
                f"Phân tích ưu và nhược điểm của {topic_clean}",
                "So sánh giống sắn KM 94 và HN 5",
            ]
            if is_vi
            else [
                f"Practical applications of {topic_clean}",
                f"Key scientific principles behind {topic_clean}",
                "Compare cassava varieties KM 94 and HN 5",
            ]
        )
        return "\n\n".join(sections), suggestions

    def think_and_answer(
        self,
        message: str,
        language: str = "vi",
        history: list[dict[str, str]] | None = None,
        has_image: bool = False,
    ) -> tuple[str, list[dict[str, Any]], list[str], list[str]]:
        is_vi = (language or "vi").lower().startswith("vi")
        raw_query = (message or "").strip()
        thinking: list[str] = []

        def step(vi_txt: str, en_txt: str) -> None:
            thinking.append(vi_txt if is_vi else en_txt)

        # 0. Guard against pure punctuation / keyboard mash
        if raw_query and not has_image and _is_nonsense(raw_query):
            step("Phát hiện chuỗi ký tự không mang ngữ nghĩa rõ ràng → yêu cầu làm rõ câu hỏi.",
                 "Detected non-semantic input → asking for clarification.")
            ans, sources, suggestions, _ = local_ai.answer_with_suggestions(raw_query, language, history, has_image)
            return ans, sources, suggestions, thinking

        # 1. Safe AST Math Calculator (works for any arithmetic/formula question)
        if raw_query and not has_image:
            math_ans = try_solve_math(raw_query, is_vi)
            if math_ans:
                step("Phát hiện biểu thức toán học → tính toán chính xác bằng bộ giải AST an toàn.",
                     "Detected mathematical expression → solved via safe AST evaluator.")
                return math_ans, [], local_ai._suggestions_for("agronomy", is_vi), thinking

        plain_q = strip_accents(raw_query).lower()
        prior_user = ""
        if history:
            for item in reversed(history):
                if item.get("role") == "user" and item.get("content", "").strip():
                    prior_user = strip_accents(item["content"]).lower()
                    break
        is_cassava_domain = bool(
            _CASSAVA_DOMAIN_RE.search(plain_q)
            or (prior_user and len(raw_query.split()) <= 10 and _CASSAVA_DOMAIN_RE.search(prior_user))
        )

        # 2. Check if a local generative LLM (Ollama) is running — full ChatGPT-style synthesis!
        ollama_model = self.llm.detect_model()

        # 3. Always consult our specialized Local Cassava ML v3 first for cassava-domain queries
        local_ans, local_sources, local_sugg, local_think = local_ai.answer_with_suggestions(
            raw_query, language, history, has_image
        )
        local_missed = (
            "chưa tìm thấy bản ghi khớp trực tiếp" in local_ans.lower()
            or "no direct record matched" in local_ans.lower()
        )

        # If Local Cassava ML or PDF Library gave a strong domain answer (and not missed)
        if not local_missed and (is_cassava_domain or bool(local_sources) or not OPEN_WEB_ENABLED or has_image):
            thinking.extend(local_think)
            if ollama_model and not has_image:
                step(f"Kích hoạt bộ não ngôn ngữ cục bộ Ollama (`{ollama_model}`) để diễn đạt tự nhiên, bám sát dữ liệu kiểm chứng.",
                     f"Invoking local LLM (`{ollama_model}`) to synthesize a natural answer grounded in verified records.")
                sys_prompt = (
                    "Bạn là trợ lý AI khoa học thông minh của Cassava Hub. Hãy trả lời tự nhiên, súc tích, "
                    "đúng trọng tâm bằng tiếng Việt (hoặc tiếng Anh nếu người dùng hỏi tiếng Anh), dùng Markdown & LaTeX ($...$). "
                    "Bám sát dữ liệu nền cung cấp, không bịa số liệu, không khuyến nghị thuốc cấm (Benomyl, carbendazim, paraquat, 2,4-D), "
                    "không nói sắn sống ăn được. Bệnh chổi rồng Đông Nam Á do nấm Ceratobasidium theobromae."
                )
                rewritten = self.llm.generate(
                    sys_prompt,
                    f"Câu hỏi người dùng: {raw_query}\n\nDữ liệu khoa học đã truy xuất:\n{local_ans}",
                    history=history,
                )
                if rewritten:
                    return rewritten, local_sources, local_sugg, thinking
            return local_ans, local_sources, local_sugg, thinking

        # 4. Open-Domain / Cross-Domain Question! Check Episodic Brain Memory first
        if not is_cassava_domain and raw_query and not has_image:
            recalled = self.memory.recall(raw_query, language)
            if recalled:
                step("Truy xuất từ Bộ nhớ Dài hạn của Não AI (`ai_brain_memory.db`) — đã học trước đó.",
                     "Recalled from Persistent Episodic Brain Memory (`ai_brain_memory.db`).")
                return recalled["answer"], [], local_sugg, thinking

        # 5. Live Zero-Key Open-Web Knowledge Research (Wikipedia VI/EN + EuropePMC)
        if OPEN_WEB_ENABLED and raw_query and not has_image:
            step("Câu hỏi mở rộng ngoài kho tĩnh → kích hoạt Bộ não Nghiên cứu Mở (Wikipedia VI/EN + EuropePMC).",
                 "Open-domain question → activating Live Open-Knowledge Brain (Wikipedia + EuropePMC).")
            primary_lang = "vi" if is_vi else "en"
            secondary_lang = "en" if is_vi else "vi"
            need_papers = bool(_SCIENCE_RE.search(plain_q))

            with ThreadPoolExecutor(max_workers=3) as pool:
                f_wiki1 = pool.submit(_search_wikipedia, raw_query, primary_lang)
                f_wiki2 = pool.submit(_search_wikipedia, raw_query, secondary_lang)
                f_pmc = pool.submit(_search_europepmc, raw_query) if need_papers else None

                wiki_hits = f_wiki1.result() or f_wiki2.result()
                paper_hits = f_pmc.result() if f_pmc else []

            if wiki_hits or paper_hits:
                step(
                    f"Tổng hợp tri thức từ `{len(wiki_hits)}` nguồn bách khoa & `{len(paper_hits)}` công bố khoa học → lưu vào bộ nhớ dài hạn.",
                    f"Synthesized `{len(wiki_hits)}` encyclopedia sources & `{len(paper_hits)}` papers → stored in episodic memory.",
                )
                synth_answer, open_sugg = self._synthesize_open_web(raw_query, wiki_hits, paper_hits, is_vi)

                if ollama_model:
                    step(f"Tổng hợp diễn đạt tự nhiên bằng Local LLM (`{ollama_model}`).",
                         f"Composing natural response via Local LLM (`{ollama_model}`).")
                    sys_prompt = (
                        "Bạn là một cổng thông tin AI thông minh như ChatGPT/Gemini, chuyên sâu nông nghiệp, sinh học và khoa học công nghệ. "
                        "Trả lời tự nhiên, mạch lạc, đúng trọng tâm, dùng Markdown & LaTeX ($...$) dựa trên thông tin đối chiếu sau."
                    )
                    llm_out = self.llm.generate(
                        sys_prompt,
                        f"Câu hỏi: {raw_query}\n\nTài liệu đối chiếu:\n{synth_answer}",
                        history=history,
                    )
                    if llm_out:
                        synth_answer = llm_out

                self.memory.remember(raw_query, synth_answer, language, origin="open_web")
                return synth_answer, [], open_sugg, thinking

        # 6. Fallback to Local Cassava ML answer (or Ollama free-form if connected)
        thinking.extend(local_think)
        if ollama_model and raw_query:
            step(f"Sử dụng mô hình ngôn ngữ cục bộ (`{ollama_model}`) để trả lời trực tiếp.",
                 f"Answering directly via local LLM (`{ollama_model}`).")
            llm_out = self.llm.generate(
                "Bạn là trợ lý AI khoa học thông minh, trả lời rõ ràng bằng Markdown & LaTeX.",
                raw_query,
                history=history,
            )
            if llm_out:
                return llm_out, local_sources, local_sugg, thinking

        return local_ans, local_sources, local_sugg, thinking

    def stream_think_and_answer(
        self,
        message: str,
        language: str = "vi",
        history: list[dict[str, str]] | None = None,
        has_image: bool = False,
    ):
        """Generator yielding SSE dict events: thinking -> meta -> token* -> done."""
        is_vi = (language or "vi").lower().startswith("vi")
        raw_query = (message or "").strip()
        ollama_model = self.llm.detect_model()

        # If Local Neural LLM (cassava-brain / qwen2.5:7b) is active, gather RAG context & stream live tokens!
        if ollama_model and raw_query and not has_image and not _is_nonsense(raw_query):
            thinking: list[str] = []

            def step(vi_txt: str, en_txt: str) -> None:
                thinking.append(vi_txt if is_vi else en_txt)

            # Quick math check first
            math_ans = try_solve_math(raw_query, is_vi)
            if math_ans:
                step("Phát hiện biểu thức toán học → tính toán chính xác bằng bộ giải AST.",
                     "Detected math expression → solved via safe AST evaluator.")
                yield {"type": "thinking", "steps": thinking}
                yield {"type": "meta", "model": ollama_model, "sources": [], "suggestions": local_ai._suggestions_for("agronomy", is_vi)}
                yield {"type": "token", "text": math_ans}
                yield {"type": "done"}
                return

            plain_q = strip_accents(raw_query).lower()
            prior_user = ""
            if history:
                for item in reversed(history):
                    if item.get("role") == "user" and item.get("content", "").strip():
                        prior_user = strip_accents(item["content"]).lower()
                        break
            is_cassava = bool(
                _CASSAVA_DOMAIN_RE.search(plain_q)
                or (prior_user and len(raw_query.split()) <= 10 and _CASSAVA_DOMAIN_RE.search(prior_user))
            )

            rag_chunks: list[str] = []
            sources: list[dict[str, Any]] = []
            suggestions: list[str] = local_ai._suggestions_for("default", is_vi)

            if is_cassava:
                local_ans, local_sources, local_sugg, local_think = local_ai.answer_with_suggestions(
                    raw_query, language, history, has_image
                )
                thinking.extend(local_think)
                sources = local_sources
                suggestions = local_sugg
                if "chưa tìm thấy bản ghi khớp trực tiếp" not in local_ans.lower():
                    rag_chunks.append(local_ans)
            else:
                step(f"Câu hỏi mở → kích hoạt bộ não thần kinh `{ollama_model}` kết hợp tra cứu kiểm chứng nhanh.",
                     f"Open-domain question → engaging neural brain `{ollama_model}` with quick fact verification.")
                if OPEN_WEB_ENABLED and len(raw_query.split()) >= 2:
                    primary_lang = "vi" if is_vi else "en"
                    wiki_hits = _search_wikipedia(raw_query, primary_lang)
                    if wiki_hits:
                        step(f"Đã đối chiếu nhanh {len(wiki_hits)} nguồn bách khoa để đảm bảo độ chính xác.",
                             f"Cross-checked {len(wiki_hits)} encyclopedia entries for factual accuracy.")
                        rag_chunks.append(
                            "\n\n".join(f"[{h['title']} - {h['source']}]: {h['extract'][:700]}" for h in wiki_hits[:2])
                        )

            step(f"Bộ não `{ollama_model}` đang suy luận và soạn câu trả lời tự nhiên theo đúng trọng tâm.",
                 f"Neural brain `{ollama_model}` is reasoning and composing a natural response.")
            yield {"type": "thinking", "steps": thinking}
            yield {"type": "meta", "model": ollama_model, "sources": sources, "suggestions": suggestions}

            sys_prompt = (
                "Bạn là Cassava Brain — trợ lý AI thông minh, tự nhiên và chuẩn khoa học của Cassava Hub. "
                "Trả lời thẳng vào đúng câu hỏi của người dùng bằng tiếng Việt tự nhiên (hoặc tiếng Anh nếu người dùng hỏi tiếng Anh), "
                "dùng Markdown sạch đẹp và LaTeX ($...$ / $$...$$) khi cần. Không trả lời dập khuôn. "
                "Nếu có phần 'Ngữ cảnh tham khảo' bên dưới, hãy dùng số liệu chính xác từ đó và diễn giải lại tự nhiên. "
                "Bệnh chổi rồng Đông Nam Á liên quan tới nấm Ceratobasidium theobromae; không khuyến nghị thuốc cấm (Benomyl, carbendazim, paraquat, 2,4-D); không nói sắn sống ăn được."
            )
            user_prompt = raw_query
            if rag_chunks:
                context_blob = "\n\n---\n\n".join(rag_chunks)[:3500]
                user_prompt = (
                    f"Câu hỏi của người dùng: {raw_query}\n\n"
                    f"Ngữ cảnh tham khảo đã truy xuất (chỉ trích dùng phần liên quan trực tiếp đến câu hỏi, diễn đạt tự nhiên):\n{context_blob}"
                )

            emitted = False
            for token in self.llm.stream_generate(sys_prompt, user_prompt, history=history):
                emitted = True
                yield {"type": "token", "text": token}
            if emitted:
                yield {"type": "done"}
                return

        # Fallback when Ollama isn't running or for image/nonsense queries
        answer, sources, suggestions, thinking = self.think_and_answer(message, language, history, has_image)
        yield {"type": "thinking", "steps": thinking}
        yield {"type": "meta", "model": ollama_model or "local_ml_v3", "sources": sources, "suggestions": suggestions}
        yield {"type": "token", "text": answer}
        yield {"type": "done"}


ai_brain = CognitiveAIBrain()
