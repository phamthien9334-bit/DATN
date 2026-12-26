"""Data cleaning, corpus synthesis, and Machine Learning training pipeline for Cassava Hub Local AI.

Usage:
    python scripts/train_local_ai.py

Pipeline stages:
  1. Harvest & clean multi-source datasets (Unicode NFC, HTML/noise stripping, deduplication):
     - 56 Cassava Varieties (VI + EN) enriched with multi-country field trial evidence (varietySources.js)
     - 20 Pests & Diseases (VI + EN)
     - 96 Peer-reviewed PubMed/EuropePMC research papers & abstracts (research_news.json)
     - 70 Library Publications + 225 individual chapters/articles (documents.json)
     - 14 Landmark Genomics References (genomicsReferences.js)
     - 18 Chromosome profiles + 8 functional gene families mined from 36,299 genes (gene_cache.db)
       and 29,735 RefSeq coding sequences (gene_sequences.db)
     - 20 Deep scientific, agronomic, toxicology, biocontrol, and bioinformatics programming modules
  2. Clean stale/unverified entries from qa_cache.db
  3. Train Hybrid ML Representation:
     - Word (1..2-gram) + Char-boundary (3..4-gram) Sublinear TF-IDF sparse matrix
     - Truncated SVD (Latent Semantic Analysis, k=96) L2-normalized dense semantic embeddings
     - L2-regularized Multinomial Logistic Softmax Intent Classifier (10 intents, bilingual VI/EN)
     - SQLite FTS5 Okapi BM25 lexical index

Artifacts written:
  - backend/data/knowledge_corpus.json   (cleaned portable corpus, committed to Git)
  - backend/local_ai_kb.db               (SQLite FTS5 + document store)
  - backend/local_ai_vectors.npz         (compact float32 SVD embeddings, TF-IDF CSR & Softmax weights)
"""

from __future__ import annotations

import html
import json
import math
import os
import re
import sqlite3
import subprocess
import unicodedata
from collections import Counter
from contextlib import closing
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
FRONTEND_DATA = ROOT / "frontend" / "src" / "data"
CORPUS_PATH = BACKEND_DIR / "data" / "knowledge_corpus.json"
DEFAULT_DB_PATH = Path(os.getenv("LOCAL_AI_DB_PATH", "").strip() or (BACKEND_DIR / "local_ai_kb.db"))
DEFAULT_VEC_PATH = Path(os.getenv("LOCAL_AI_VEC_PATH", "").strip() or (BACKEND_DIR / "local_ai_vectors.npz"))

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

# --- 1. Data Cleaning Utilities ---
_TAG_RE = re.compile(r"<[^>]+>")
_CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\ufeff]")
_MULTI_SPACE_RE = re.compile(r"[ \t]+")
_MULTI_NL_RE = re.compile(r"\n{3,}")


def clean_text(value: Any) -> str:
    """Normalize Unicode NFC, decode HTML entities, strip control/tag noise, and clean whitespace."""
    if value is None:
        return ""
    text = str(value)
    text = unicodedata.normalize("NFC", html.unescape(text))
    text = _CTRL_RE.sub("", text)
    text = _TAG_RE.sub(" ", text)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [_MULTI_SPACE_RE.sub(" ", line).strip() for line in text.split("\n")]
    text = "\n".join(lines).strip()
    return _MULTI_NL_RE.sub("\n\n", text)


def strip_accents(text: str) -> str:
    norm = unicodedata.normalize("NFD", text or "")
    out = "".join(ch for ch in norm if unicodedata.category(ch) != "Mn")
    return out.replace("đ", "d").replace("Đ", "D")


def extract_features(text: str, include_char_ngrams: bool = True) -> list[str]:
    """Extract normalized word unigrams, bigrams, and character-boundary 3..4-grams."""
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
        for w in words[:80]:
            if len(w) >= 4:
                padded = f"^{w}$"
                for n in (3, 4):
                    for idx in range(len(padded) - n + 1):
                        features.append(f"#{padded[idx:idx + n]}")
    return features


def expand_synonyms(text: str) -> str:
    plain = strip_accents(text).lower()
    extras = []
    for group in SYNONYM_GROUPS:
        if any(term in plain for term in group):
            extras.extend(group)
    return " ".join(extras)


def load_js_export(js_path: Path, export_names: list[str]) -> dict[str, Any]:
    imports = ", ".join(export_names)
    obj = ", ".join(export_names)
    script = (
        f"import {{ {imports} }} from {json.dumps(js_path.as_uri())};"
        f"console.log(JSON.stringify({{ {obj} }}));"
    )
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return json.loads(proc.stdout)


def parse_number_range(value: str) -> tuple[float, float]:
    nums = [float(n.replace(",", ".")) for n in re.findall(r"\d+(?:[.,]\d+)?", str(value or ""))]
    if not nums:
        return (0.0, 0.0)
    return (min(nums), max(nums))


# --- 2. Deep Expert Scientific & Bioinformatics Programming Modules ---
CURATED_KNOWLEDGE: list[dict[str, str]] = [
    {
        "id": "physiology_growth_c3c4_drought",
        "category": "physiology",
        "title_vi": "Sinh lý học cây sắn: 4 giai đoạn sinh trưởng, quang hợp trung gian C3-C4 và cơ chế chịu hạn",
        "title_en": "Cassava Physiology: 4 Growth Stages, C3-C4 Intermediate Photosynthesis, and Drought Tolerance",
        "keywords": "sinh ly giai doan sinh truong quang hop C3 C4 PEP carboxylase chiu han khi khong pH dat nhiet do luong mua FAO CIAT",
        "content_vi": (
            "### Sinh lý học & Yêu cầu Sinh thái Cây Sắn (*Manihot esculenta* Crantz)\n\n"
            "1. **4 giai đoạn sinh trưởng sinh lý (chu kỳ 8–12 tháng):**\n"
            "   - *Giai đoạn I — Nảy mầm & bén rễ (0–2 tháng):* Chồi và rễ bất định mọc từ mắt hom dựa hoàn toàn vào dinh dưỡng dự trữ trong hom.\n"
            "   - *Giai đoạn II — Phát triển tán lá & tượng củ (2–4 tháng):* Tán lá phát triển mạnh; một số rễ sợi chuyển hóa thành **rễ củ dự trữ tinh bột** dưới điều hòa của auxin và cân bằng nguồn–sức chứa (*source–sink*). Đây là giai đoạn nhạy cảm nhất với cỏ dại và thiếu nước.\n"
            "   - *Giai đoạn III — Phình củ & tích lũy tinh bột cực đại (4–8+ tháng):* Đường sucrose từ lá vận chuyển mạnh qua mạch rây xuống củ.\n"
            "   - *Giai đoạn IV — Chín sinh lý & ngủ nghỉ (8–12 tháng):* Lá già rụng dần, hàm lượng chất khô và tinh bột đạt đỉnh.\n"
            "2. **Quang hợp trung gian $\\text{C}_3\\text{--}\\text{C}_4$:** Sắn là cây $\\text{C}_3$ nhưng có hoạt tính enzyme **PEP carboxylase** cao, giúp tái cố định $\\text{CO}_2$ hô hấp nội bào khi khí khổng đóng một phần dưới nắng gắt và nhiệt độ cao.\n"
            "3. **Ngưỡng sinh thái tối ưu:** Nhiệt độ **25–29 °C** (ngừng sinh trưởng khi `< 16 °C`), lượng mưa **1.000–1.500 mm/năm** (vẫn sống được ở vùng bán khô hạn `500 mm`), đất tơi xốp thoát nước tốt có **pH 5,0–6,5** (chịu chua và độc nhôm tốt tới `pH 4,0`, nhưng rất sợ ngập úng).\n"
            "4. **Cơ chế chịu hạn 4 tầng:** Đóng khí khổng cực nhanh khi thiếu ẩm → rụng bớt lá già giảm thoát hơi nước → duy trì quang hợp nền ở lá ngọn → hệ rễ ăn sâu `> 2 m` hút ẩm tầng đất sâu."
        ),
        "content_en": (
            "### Cassava Physiology, C3-C4 Photosynthesis & Ecological Optimums\n\n"
            "1. **Four growth stages:** (I) Sprouting & establishment (0–2 mo) → (II) Canopy formation & storage root initiation (2–4 mo, critical weed-free window) → (III) Maximum root bulking & starch translocation (4–8+ mo) → (IV) Maturation (8–12 mo).\n"
            "2. **C3–C4 intermediate photosynthesis:** Elevated **PEP carboxylase** activity re-fixes internal respiratory CO₂ during partial stomatal closure under high irradiance and heat.\n"
            "3. **Soil & climate:** Optimal daytime temperature **25–29 °C** (stalls `< 16 °C`), annual rainfall **1,000–1,500 mm** (survives `500 mm`), well-drained sandy-loam/loam soils at **pH 5.0–6.5** (tolerates Al-toxic acidic soils down to `pH 4.0`; intolerant of waterlogging).\n"
            "4. **Drought avoidance:** Rapid stomatal closure, older leaf shedding, residual apical photosynthesis, and deep rooting (`> 2 m`)."
        ),
    },
    {
        "id": "agronomy_reimann_starch_math",
        "category": "agronomy",
        "title_vi": "Công thức cân Reimann (tỷ trọng củ) tính nhanh hàm lượng chất khô và tinh bột sắn",
        "title_en": "Reimann Balance Specific Gravity Formula for Cassava Dry Matter and Starch Content",
        "keywords": "can Reimann ty trong specific gravity cong thuc tinh chat kho tinh bot W_air W_water Kawano CIAT chu bot",
        "content_vi": (
            "### Phương pháp Cân Reimann Tính Nhanh Chất khô & Chữ bột (Chuẩn CIAT)\n\n"
            "Các nhà máy tinh bột và trạm khảo nghiệm xác định nhanh chất lượng củ tươi không cần sấy khô bằng **tỷ trọng (Specific Gravity - SG)**:\n\n"
            "1. **Quy trình cân:** Cân mẫu củ tươi sạch bùn đất (chuẩn **5 kg**) ngoài không khí ($W_{\\text{kk}}$), sau đó nhúng ngập hoàn toàn rổ củ trong nước để cân khối lượng trong nước ($W_{\\text{nước}}$).\n"
            "2. **Công thức tính tỷ trọng ($\\text{SG}$):**\n"
            "   `SG = W_kk / (W_kk - W_nước)`\n"
            "3. **Công thức hồi quy CIAT (Kawano et al.) tính % Chất khô (DM) & % Tinh bột:**\n"
            "   - `Chất khô (% DM) = 158,1 × SG - 136,4`\n"
            "   - `Tinh bột ước tính (%) ≈ % DM - 11,5` *(hoặc `112,1 × SG - 106,4` tùy hiệu chuẩn nhà máy)*.\n"
            "- **Ví dụ thực tế:** Mẫu `5,0 kg` củ ngoài không khí, cân trong nước được `0,55 kg` → `SG = 5 / (5 - 0,55) = 1,1236` → **Chất khô ≈ `41,24%`**, **Tinh bột ≈ `29,7%`**.\n"
            "- *Mẹo:* Bạn có thể nhắn trực tiếp số cân ngoài không khí và trong nước vào khung chat, mình sẽ tự động tính ngay tỷ trọng, % chất khô và chữ bột cho bạn!"
        ),
        "content_en": (
            "### Reimann Balance & CIAT Specific Gravity Equations for Dry Matter & Starch\n\n"
            "1. **Measurement:** Weigh a clean root sample (typically **5 kg**) in air ($W_{\\text{air}}$) and submerged in water ($W_{\\text{water}}$).\n"
            "2. **Specific Gravity:** `SG = W_air / (W_air - W_water)`\n"
            "3. **CIAT Regression (Kawano et al.):**\n"
            "   - `Dry Matter (% DM) = 158.1 × SG - 136.4`\n"
            "   - `Estimated Fresh Starch (%) ≈ % DM - 11.5`\n"
            "- *Tip:* Send your air and water weights directly in chat and I will compute SG, % DM, and estimated starch automatically!"
        ),
    },
    {
        "id": "genomics_reference_v8",
        "category": "genomics",
        "title_vi": "Hệ gen tham chiếu cây sắn Manihot esculenta v8.1 (GCF_001659605.2)",
        "title_en": "Cassava Reference Genome Manihot esculenta v8.1 (GCF_001659605.2)",
        "keywords": "Manihot esculenta v8 v8.1 GCF_001659605.2 AM560-2 2n=36 18 chromosomes genome reference DOE-JGI NCBI Ensembl Plants 36299 29735",
        "content_vi": (
            "### Hệ gen tham chiếu cây sắn (*Manihot esculenta* Crantz)\n\n"
            "- **Dòng chuẩn quốc tế:** `AM560-2` (dòng cận giao một phần, chú giải bởi DOE-JGI / NCBI RefSeq / Ensembl Plants).\n"
            "- **Phiên bản lắp ráp:** `M.esculenta_v8` (RefSeq: `GCF_001659605.2`), lắp ráp hoàn chỉnh cấp nhiễm sắc thể (**2n = 36**, **18 cặp NST**, kích thước ~**750 Mbp**).\n"
            "- **Tiến hóa hệ gen:** Sắn chia sẻ một sự kiện nhân đôi toàn bộ hệ gen cổ đại (*paleotetraploidy*) với cây cao su (*Hevea brasiliensis*) và có lịch sử lai xa với các loài *Manihot* hoang dã (*Bredeson et al., 2016, Nature Biotechnology*).\n"
            "- **CSDL trên Cassava Hub:** Lập chỉ mục đầy đủ **36.299 gen** và **29.735 trình tự mã hóa (CDS)** phục vụ tra cứu nhanh, **Local BLAST**, **Thiết kế mồi PCR** và trình duyệt **IGV.js** tại `/tra-cuu-gen`."
        ),
        "content_en": (
            "### Cassava (*Manihot esculenta*) Reference Genome v8.1\n\n"
            "- **Reference line:** `AM560-2` (`M.esculenta_v8`, RefSeq `GCF_001659605.2`), diploid **2n = 36** (**18 chromosomes**, ~**750 Mbp**).\n"
            "- **Evolution:** Shares a paleotetraploid whole-genome duplication with rubber tree (*Hevea brasiliensis*) (*Bredeson et al., 2016, Nature Biotechnology*).\n"
            "- **Cassava Hub coverage:** **36,299 indexed genes** and **29,735 RefSeq CDS** sequences integrated with Local BLAST, PCR Primer Design, and IGV.js."
        ),
    },
    {
        "id": "genomics_cmd2_resistance",
        "category": "genomics",
        "title_vi": "Locus kháng bệnh khảm lá sắn CMD2 (gen MePOLD1) trên nhiễm sắc thể số 12",
        "title_en": "CMD2 Cassava Mosaic Disease Resistance Locus (MePOLD1) on Chromosome 12",
        "keywords": "CMD2 MeCMD2 MePOLD1 110628780 LOC110628780 chromosome 12 NST 12 khang kham la SLCMV mosaic resistance marker S12_7926132 TMEB419 HN1 HN3 HN5 Lim 2022",
        "content_vi": (
            "### Locus kháng bệnh khảm lá sắn `CMD2` (Gen nhân quả `MePOLD1`)\n\n"
            "- **Vị trí & GeneID:** Nằm trên **Nhiễm sắc thể số 12**, liên kết chặt với chỉ thị SNP `S12_7926132`. Công trình của *Lim và cs. (2022, Nature Communications)* xác định đột biến điểm không đồng nghĩa (nsSNP) trên gen **`MePOLD1`** (`LOC110628780`, GeneID: `110628780` — *DNA polymerase delta subunit 1*) là cơ chế tạo tính kháng trội tự nhiên chống lại begomovirus gây bệnh khảm lá (CMD / SLCMV).\n"
            "- **Các nguồn kháng bổ sung:** Bên cạnh `CMD2` (đơn gen trội), các chương trình chọn giống còn kết hợp tính kháng đa gen `CMD1` (từ *Manihot glaziovii*) và `CMD3` để chống đột biến vượt kháng của virus.\n"
            "- **Ứng dụng tại Việt Nam:** Là nền tảng di truyền tạo ra thế hệ giống sắn kháng khảm lá chủ lực **HN1, HN3, HN5, HN36, HN80, HN97**."
        ),
        "content_en": (
            "### `CMD2` Mosaic Resistance Locus (`MePOLD1` / `LOC110628780`)\n\n"
            "- **Causal gene:** Mapped to **Chromosome 12** (marker `S12_7926132`). *Lim et al. (2022, Nature Communications)* identified nonsynonymous SNPs in **`MePOLD1`** (`LOC110628780`, DNA polymerase delta subunit 1) conferring dominant begomovirus resistance.\n"
            "- **Breeding deployment:** Stacked with polygenic `CMD1`/`CMD3` resistance and deployed via MAS in Vietnamese CMD-resistant cultivars (**HN1, HN3, HN5, HN36, HN80, HN97**)."
        ),
    },
    {
        "id": "genomics_megbss1_starch",
        "category": "genomics",
        "title_vi": "Gen MeGBSS1 (LOC110609003) và công nghệ chỉnh sửa tinh bột sắn nếp (Waxy Cassava)",
        "title_en": "MeGBSS1 (LOC110609003) and Waxy Amylose-Free Cassava Starch Engineering",
        "keywords": "MeGBSS1 GBSS1 LOC110609003 110609003 amylose amylopectin waxy starch tinh bot nep SBE pullulanase CRISPR/Cas9",
        "content_vi": (
            "### Gen `MeGBSS1` (`LOC110609003`) & Sinh tổng hợp Tinh bột Sắn\n\n"
            "- **Chức năng phân tử:** Tinh bột củ sắn tự nhiên gồm **15–25% amylose** (mạch thẳng, do **`MeGBSS1`** — *Granule-Bound Starch Synthase I*, GeneID `110609003` tổng hợp) và **75–85% amylopectin** (mạch nhánh, do hệ enzyme `SS`, `SBEI/SBEII` và `ISA` tổng hợp).\n"
            "- **Ứng dụng CRISPR/Cas9:** Bất hoạt `MeGBSS1` tạo ra **sắn nếp (*waxy cassava*, ~0% amylose, ~100% amylopectin)** có độ trong suốt cao, độ nhớt ổn định và không bị thoái hóa tách nước khi cấp đông–rã đông.\n"
            "- **Ngược lại:** Giảm hoạt tính enzyme phân nhánh **`MeSBE1/MeSBE2`** tạo tinh bột giàu amylose (*resistant starch* — tinh bột kháng tiêu hóa), tốt cho thực phẩm chỉ số đường huyết thấp (low-GI)."
        ),
        "content_en": (
            "### `MeGBSS1` (`LOC110609003`) & Starch Pathway Engineering\n\n"
            "- **Biochemistry:** Normal cassava root starch contains **15–25% amylose** (synthesized by **`MeGBSS1`**, GeneID `110609003`) and **75–85% amylopectin** (synthesized by soluble starch synthases and branching enzymes `MeSBE1/2`).\n"
            "- **CRISPR targets:** Knocking out `MeGBSS1` yields **waxy (amylose-free)** starch with superior freeze-thaw stability; knocking down `MeSBE1/2` yields high-amylose **resistant starch**."
        ),
    },
    {
        "id": "genomics_sweet_transporters",
        "category": "genomics",
        "title_vi": "Họ gen vận chuyển đường MeSWEET và chỉnh sửa MeSWEET10a kháng bệnh bạc lá vi khuẩn (CBB)",
        "title_en": "MeSWEET Sugar Transporters and MeSWEET10a Promoter Editing for CBB Resistance",
        "keywords": "SWEET MeSWEET MeSWEET10a sugar transporter phloem loading TAL20 Xanthomonas CBB bac la vi khuan",
        "content_vi": (
            "### Họ gen vận chuyển đường `MeSWEET` & Cơ chế Kháng Bệnh Bạc lá (CBB)\n\n"
            "- **Vai trò sinh lý:** Họ protein `MeSWEET` điều phối nạp sucrose vào mạch rây và phân bổ đường về củ.\n"
            "- **Tương tác ký chủ – mầm bệnh:** Vi khuẩn *Xanthomonas phaseoli* pv. *manihotis* (gây bệnh bạc lá CBB) tiết protein **TAL20** bám vào hộp **EBE** trên vùng promoter của gen **`MeSWEET10a`**, ép tế bào sắn bơm đường ra khoảng gian bào nuôi vi khuẩn.\n"
            "- **Giải pháp chỉnh sửa hệ gen:** Dùng CRISPR/Cas9 chỉnh sửa chính xác vùng hộp EBE trên promoter `MeSWEET10a` giúp chặn hoàn toàn TAL20, mang lại tính kháng CBB mạnh mà vẫn giữ nguyên năng suất củ!"
        ),
        "content_en": (
            "### `MeSWEET` Transporters & `MeSWEET10a` EBE Editing Against Bacterial Blight\n\n"
            "- *Xanthomonas phaseoli* pv. *manihotis* injects effector **TAL20**, binding the **EBE** box in the **`MeSWEET10a`** promoter to force sugar efflux into the apoplast.\n"
            "- **CRISPR solution:** Precise editing of the `MeSWEET10a` EBE promoter motif abolishes TAL20 induction and confers strong CBB resistance without yield penalty."
        ),
    },
    {
        "id": "toxicology_hcn_fao_silage_ethanol",
        "category": "safety",
        "title_vi": "Độc tố HCN (Linamarin), ngưỡng an toàn FAO/WHO (10 mg/kg), chế biến thực phẩm, ủ chua và bioethanol",
        "title_en": "Cyanogenic Glucosides (HCN), FAO/WHO Safety Limit (10 mg/kg), Detoxification, Silage, and Bioethanol",
        "keywords": "HCN cyanide linamarin lotaustralin CYP79D1 CYP79D2 UGT85K4 UGT85K5 linamarase FAO WHO 10 mg/kg ppm an song ngo doc u chua silage chan nuoi bioethanol tinh bot bien tinh",
        "content_vi": (
            "### Hóa sinh Độc tố HCN, Ngưỡng An toàn FAO/WHO & Chuỗi Giá trị Chế biến\n\n"
            "1. **Con đường sinh tổng hợp & giải phóng HCN:** Valine/Isoleucine → **`CYP79D1 / CYP79D2`** → `CYP71E7` → **`UGT85K4 / UGT85K5`** tạo ra **linamarin (90–95%)** và **lotaustralin (5–10%)** tích trữ trong không bào. Khi mô củ/lá bị nghiền vỡ, enzyme **`linamarase`** ở vách tế bào thủy phân linamarin thành acetone cyanohydrin và giải phóng khí độc **HCN**.\n"
            "2. **Phân nhóm & Ngưỡng an toàn quốc tế:**\n"
            "   - *Sắn ngọt (ăn tươi):* `< 50 mg HCN/kg` củ tươi (vẫn **bắt buộc** phải gọt vỏ, ngâm và luộc chín mở vung).\n"
            "   - *Sắn đắng (công nghiệp — KM94, Rayong 9...):* `100 – 400+ mg HCN/kg` củ tươi — **tuyệt đối không luộc ăn trực tiếp**.\n"
            "   - **Tiêu chuẩn FAO/WHO Codex:** Bột sắn/sản phẩm ăn được phải có dư lượng HCN tổng số **`≤ 10 mg/kg` (10 ppm)**.\n"
            "3. **Chế biến công nghiệp & chăn nuôi an toàn:**\n"
            "   - *Ủ chua (Silage) lá sắn & bã sắn cho gia súc:* Lên men yếm khí với vi khuẩn lactic (hạ `pH < 4,0` trong 21–30 ngày) hoặc phơi héo giúp giảm 70–90% HCN và giàu đạm (lá sắn chứa 20–25% protein thô).\n"
            "   - *Tinh bột biến tính & Bioethanol:* Tinh bột sắn là nguyên liệu chủ lực sản xuất cồn sinh học **E5/E10** và tinh bột biến tính (acetylated, cross-linked) cho thực phẩm, giấy, dệt và dược phẩm."
        ),
        "content_en": (
            "### Cyanogenic Glucosides (HCN), FAO/WHO 10 mg/kg Limit & Processing\n\n"
            "1. **Pathway:** **`CYP79D1/D2`** → `CYP71E7` → **`UGT85K4/K5`** synthesize **linamarin (90–95%)** and **lotaustralin**. Tissue disruption brings them into contact with **`linamarase`**, releasing toxic **HCN**.\n"
            "2. **Thresholds:** Sweet cultivars `< 50 mg HCN/kg` fresh weight (still require peeling, soaking & uncovered boiling); bitter industrial cultivars `> 100–400 mg/kg` (**never eat raw or boiled**). **FAO/WHO Codex maximum limit for edible cassava flour is `≤ 10 mg HCN/kg` (10 ppm)**.\n"
            "3. **Value chain:** Lactic acid anaerobic **silage** (`pH < 4.0`, 21–30 days) detoxifies leaves/pulp for livestock feed; industrial starch powers **E5/E10 bioethanol** and **modified starches**."
        ),
    },
    {
        "id": "biocontrol_anagyrus_typhlodromalus_ipm",
        "category": "agronomy",
        "title_vi": "Đấu tranh sinh học kinh điển trên sắn (Ong Anagyrus lopezi, bắt mồi Typhlodromalus aripo) & IPM",
        "title_en": "Classical Biological Control in Cassava (Anagyrus lopezi, Typhlodromalus aripo) & Safe IPM",
        "keywords": "dau tranh sinh hoc thien dich ong ky sinh Anagyrus lopezi rep sap bot hong Phenacoccus manihoti Typhlodromalus aripo nhen xanh Mononychellus tanajoa Lasiodiplodia IPM thuoc BVTV",
        "content_vi": (
            "### Đấu tranh Sinh học & Quản lý Dịch hại Tổng hợp (IPM) trên Cây Sắn\n\n"
            "1. **Ong ký sinh *Anagyrus lopezi* diệt Rệp sáp bột hồng (*Phenacoccus manihoti*):** Một trong những thành công đấu tranh sinh học lớn nhất lịch sử nông nghiệp thế giới (IITA & CIAT triển khai tại châu Phi và Đông Nam Á, gồm Việt Nam–Thái Lan). Ong cái đẻ trứng chuyên biệt vào rệp sáp, giảm 85–95% quần thể rệp mà không cần phun thuốc hóa học diện rộng (phun thuốc trừ sâu phổ rộng sẽ giết chết ong thiên địch và làm rệp bùng phát nặng hơn!).\n"
            "2. **Nhện bắt mồi *Typhlodromalus aripo* kiểm soát Nhện xanh (*Mononychellus tanajoa*):** Trú ẩn ở đỉnh sinh trưởng ban ngày và săn nhện hại vào ban đêm; duy trì quần thể rất tốt khi trồng xen ngô (nhờ ăn thêm phấn hoa ngô).\n"
            "3. **Phân biệt Chổi rồng (*Ceratobasidium theobromae*) với ngộ độc thuốc trừ cỏ:** Thuốc trừ cỏ nhóm hormone (như 2,4-D bay tạt từ ruộng lân cận) làm lá non xoăn hẹp hình kim rất giống bệnh vi-rút/chổi rồng; cần kiểm tra lịch sử phun thuốc quanh vùng.\n"
            "4. **Nguyên tắc an toàn thuốc BVTV tại Việt Nam:** Tuyệt đối **không dùng hoạt chất bị cấm** (*Benomyl, Carbendazim, Paraquat, 2,4-D*); ưu tiên hom giống sạch bệnh, luân canh, bảo tồn thiên địch và chỉ dùng thuốc có trong Danh mục được phép sử dụng trên sắn."
        ),
        "content_en": (
            "### Classical Biological Control & Safe IPM in Cassava\n\n"
            "1. ***Anagyrus lopezi* vs. Pink Mealybug (*Phenacoccus manihoti*):** Host-specific parasitoid wasp achieving 85–95% suppression across Africa and Southeast Asia; avoid broad-spectrum insecticides that kill this natural enemy.\n"
            "2. ***Typhlodromalus aripo* vs. Cassava Green Mite (*Mononychellus tanajoa*):** Apex-dwelling predatory mite sustained by maize pollen in cassava–maize intercrops.\n"
            "3. **Pesticide compliance:** Never use banned chemicals in Vietnam (*Benomyl, Carbendazim, Paraquat, 2,4-D*)."
        ),
    },
    {
        "id": "agronomy_planting_technique",
        "category": "agronomy",
        "title_vi": "Kỹ thuật trồng sắn, thời vụ, chọn hom giống và mật độ chuẩn",
        "title_en": "Cassava Cultivation, Planting Seasons, Stake Selection, and Spacing",
        "keywords": "ky thuat trong san thoi vu mat do khoang cach chon hom giong cham soc dat trong lam dat vun goc",
        "content_vi": (
            "### Kỹ thuật Trồng & Chăm sóc Sắn Chuẩn Khoa học\n\n"
            "1. **Thời vụ trồng theo vùng sinh thái Việt Nam:** Miền Bắc & Bắc Trung Bộ (tháng 1–3); Tây Nguyên & Nam Trung Bộ (đầu mùa mưa tháng 4–5); Đông Nam Bộ (vụ chính tháng 4–6, vụ Đông Xuân có tưới tháng 10–11).\n"
            "2. **Tiêu chuẩn hom giống:** Chọn thân bánh tẻ (8–12 tháng tuổi) từ ruộng **sạch bệnh 100%**, đường kính 2–3 cm, chặt dài **15–20 cm** có **5–7 mắt mầm**, vết cắt sắc phẳng không dập vỏ.\n"
            "3. **Mật độ & khoảng cách:** **0,8 m × 1,0 m** (`12.500 cây/ha`) cho giống thân thẳng ít phân cành (KM419, KM94, KM140) hoặc **1,0 m × 1,0 m** (`10.000 cây/ha`) trên đất tốt/giống phân cành; dự phòng thêm 10% hom dặm.\n"
            "4. **Chăm sóc 60 ngày đầu:** Giữ sạch cỏ tuyệt đối trong 2 tháng đầu (thời điểm tượng củ) kết hợp vun gốc thoát nước."
        ),
        "content_en": (
            "### Scientific Cassava Planting & Spacing Guide\n\n"
            "- **Seasons (Vietnam):** North (Jan–Mar), Central Highlands (Apr–May), Southeast (Apr–Jun main; Oct–Nov irrigated).\n"
            "- **Stakes:** Disease-free mature stems (8–12 mo), 15–20 cm long with 5–7 nodes.\n"
            "- **Spacing:** `0.8 m × 1.0 m` (12,500 plants/ha) for erect varieties or `1.0 m × 1.0 m` (10,000 plants/ha) for branching lines (+10% reserve stakes).\n"
            "- **Critical weeding:** Keep weed-free during the first 60 DAP."
        ),
    },
    {
        "id": "agronomy_fertilizer_soil",
        "category": "agronomy",
        "title_vi": "Quy trình bón phân cân đối N-P-K + Mg/Zn và chống xói mòn đất trồng sắn",
        "title_en": "Balanced N-P-K + Mg/Zn Fertilization and Soil Conservation for Cassava",
        "keywords": "bon phan phan bon NPK dam lan kali magie kem phan huu co xoi mon dat doc trong xen dau lac ngo cai tao dat",
        "content_vi": (
            "### Quy trình Bón phân Cân đối N-P-K (+ Mg, Zn) & Bảo vệ Đất\n\n"
            "- **Đặc điểm dinh dưỡng:** Khoảng **60% tổng lượng Kali (K)** cây hút được nằm trong củ thu hoạch — trồng sắn liên tục không trả lại Kali sẽ làm kiệt đất và tụt chữ bột nhanh chóng. Công thức khuyến nghị chung cho năng suất 35–45 tấn/ha: **`80–100 kg N + 40–60 kg P₂O₅ + 80–120 kg K₂O / ha`** + **5–10 tấn phân chuồng/hữu cơ hoai mục** (bổ sung `15–20 kg MgO` và `5–10 kg ZnSO₄/ha` trên đất đỏ chua kiệt).\n"
            "- **Chia 3 lần bón:**\n"
            "  1. *Bón lót:* 100% hữu cơ + 100% Lân (P) + 25% Đạm (N) + 25% Kali (K).\n"
            "  2. *Thúc lần 1 (30–45 ngày sau trồng):* 45% N + 35% K (phát triển khung tán & tượng củ).\n"
            "  3. *Thúc lần 2 (60–90 ngày sau trồng):* 30% N + 40% K (tập trung đẩy đường về củ tạo tinh bột).\n"
            "- **Chống xói mòn đất dốc:** Lên luống theo đường đồng mức, trồng băng cỏ **Vetiver / Paspalum** và trồng xen **lạc, đậu xanh, đậu nho nhe** trong 3 tháng đầu."
        ),
        "content_en": (
            "### Balanced N-P-K (+ Mg, Zn) Fertilization & Erosion Control\n\n"
            "- **Potassium export:** ~60% of absorbed K is removed in harvested roots. Target **`80–100 kg N : 40–60 kg P₂O₅ : 80–120 kg K₂O / ha`** + **5–10 t/ha organic manure** (+ Mg & Zn on weathered acidic soils).\n"
            "- **Split schedule:** Basal (all organic + 100% P + 25% N/K) → 30–45 DAP (45% N + 35% K) → 60–90 DAP (30% N + 40% K).\n"
            "- **Slope conservation:** Contour ridges, vetiver grass strips, and early grain-legume intercropping."
        ),
    },
    {
        "id": "postharvest_ppd_storage",
        "category": "postharvest",
        "title_vi": "Hiện tượng chỉ xanh / Thối sinh lý sau thu hoạch (PPD) và cách bảo quản củ & hom sắn",
        "title_en": "Post-harvest Physiological Deterioration (PPD) and Cassava Root/Stake Storage",
        "keywords": "PPD chi xanh thoi sinh ly sau thu hoach bao quan cu bao quan hom giong scopoletin ROS MeCAT1 oxy hoa thu hoach",
        "content_vi": (
            "### Hiện tượng Chỉ xanh / Thối sinh lý sau thu hoạch (PPD)\n\n"
            "- **Cơ chế phân tử:** Trong **24–72 giờ** sau nhổ, vết thương cơ học kích hoạt bùng nổ gốc tự do **ROS** ($\\text{H}_2\\text{O}_2$) và tích tụ hợp chất coumarin **scopoletin** làm mạch dẫn củ hóa xanh đen (chỉ xanh), tiếp nối bởi nấm *Lasiodiplodia / Fusarium* xâm nhiễm gây thối.\n"
            "- **Giải pháp kỹ thuật & di truyền:** Tỉa bớt ngọn trước thu hoạch 2 tuần, hạn chế trầy xước củ, chế biến trong **24–48 giờ**, nhúng sáp paraffin/bảo quản túi PE ẩm cho sắn ăn tươi, hoặc tăng biểu hiện gen chống oxy hóa (`MeCAT1`, beta-carotene).\n"
            "- **Bảo quản hom giống:** Dựng đứng bó cây nguyên thân dưới bóng râm thoáng mát; chỉ chặt hom sát ngày trồng."
        ),
        "content_en": (
            "### Post-harvest Physiological Deterioration (PPD)\n\n"
            "- **Mechanism:** Wounding triggers an **ROS** burst and **scopoletin** accumulation within **24–72 hours**, causing blue-black vascular streaking followed by *Lasiodiplodia* rot.\n"
            "- **Control:** Pre-harvest pruning, gentle harvesting, processing within 24–48 h, paraffin waxing, and upright shaded stem storage for planting stakes."
        ),
    },
    {
        "id": "vietnam_regions_varieties",
        "category": "agronomy",
        "title_vi": "Chọn giống sắn phù hợp theo từng vùng sinh thái trọng điểm tại Việt Nam",
        "title_en": "Regional Cassava Variety Recommendations Across Vietnam",
        "keywords": "vung trong tay ninh dong nai binh phuoc gia lai dak lak tay nguyen son la yen bai mien bac dong nam bo chon giong phu hop",
        "content_vi": (
            "### Chọn giống Sắn theo Vùng Sinh thái Việt Nam\n\n"
            "- **Đông Nam Bộ (Tây Ninh, Đồng Nai, Bình Phước — tâm dịch CMD):** Ưu tiên giống kháng khảm lá mang locus `CMD2` như **HN1, HN3, HN5, HN36, HN80, HN97, KM505** từ nguồn hom sạch bệnh.\n"
            "- **Tây Nguyên (Gia Lai, Đắk Lắk, Kon Tum — diện tích lớn nhất cả nước):** Phù hợp **KM140, KM419, KM98-5, HN5** kết hợp bón cân đối Kali.\n"
            "- **Trung du & Miền núi phía Bắc (Sơn La, Yên Bái, Phú Thọ — đất dốc, mùa đông lạnh):** Phù hợp **KM94, KM98-7, BK, Sa21-12** trồng xen lạc/đậu.\n"
            "- **Duyên hải miền Trung (Bình Định, Phú Yên, Ninh Thuận):** Ưu tiên giống chịu hạn, thu sớm **KM140, KM98-1, HN3, HN36**."
        ),
        "content_en": (
            "### Regional Cassava Variety Selection in Vietnam\n\n"
            "- **Southeast (Tay Ninh, Dong Nai, Binh Phuoc — high CMD):** **HN1, HN3, HN5, HN36, HN80, HN97, KM505**.\n"
            "- **Central Highlands (Gia Lai, Dak Lak):** **KM140, KM419, KM98-5, HN5**.\n"
            "- **Northern Mountains (Son La, Yen Bai):** **KM94, KM98-7, BK, Sa21-12**.\n"
            "- **Central Coast:** **KM140, KM98-1, HN3, HN36**."
        ),
    },
    # --- Deep Programming & Bioinformatics Code Knowledge ---
    {
        "id": "code_biopython_cassava_api",
        "category": "programming",
        "title_vi": "Lập trình Python & Biopython phân tích trình tự FASTA/CDS gen sắn và gọi API Cassava Hub",
        "title_en": "Python & Biopython Programming for Cassava FASTA/CDS Analysis and Cassava Hub REST API",
        "keywords": "code python biopython fasta cds gc content dich ma translate orf api httpx requests lap trinh tin sinh hoc",
        "content_vi": (
            "### Lập trình Python / Biopython Phân tích Trình tự Gen Sắn & Gọi Cassava Hub API\n\n"
            "Dưới đây là đoạn code Python chuẩn kết hợp **Cassava Hub REST API** và **Biopython** để tải trình tự CDS thật của `MeGBSS1` (`110609003`), tính `%GC`, phiên mã ngược và dịch mã sang protein:\n\n"
            "```python\n"
            "import httpx\n"
            "from Bio.Seq import Seq\n"
            "from Bio.SeqUtils import gc_fraction\n\n"
            "BASE_URL = 'http://127.0.0.1:8000'\n\n"
            "# 1. Lấy trình tự FASTA của MeGBSS1 (LOC110609003) từ Cassava Hub\n"
            "resp = httpx.get(f'{BASE_URL}/api/genes/110609003/fasta', timeout=15)\n"
            "resp.raise_for_status()\n"
            "raw_fasta = resp.json()['fasta']\n"
            "header, seq_str = raw_fasta.split('\\n', 1)\n"
            "cds = Seq(seq_str.replace('\\n', '').strip())\n\n"
            "# 2. Phân tích sinh học phân tử với Biopython\n"
            "gc_pct = gc_fraction(cds) * 100\n"
            "protein = cds.translate(to_stop=True)\n"
            "print(f'Header: {header}')\n"
            "print(f'Length: {len(cds)} bp | GC: {gc_pct:.2f}% | Protein: {len(protein)} aa')\n"
            "print(f'N-terminal 30 aa: {protein[:30]}')\n"
            "```\n\n"
            "- **Tra cứu hàng loạt (Batch Lookup API):** Gửi `POST /api/genes/batch` với JSON `{\"queries\": [\"MeGBSS1\", \"110628780\", \"SWEET\"]}` (tối đa 200 mã/lần)."
        ),
        "content_en": (
            "### Python & Biopython Script for Cassava Gene Sequence Analysis\n\n"
            "```python\n"
            "import httpx\n"
            "from Bio.Seq import Seq\n"
            "from Bio.SeqUtils import gc_fraction\n\n"
            "resp = httpx.get('http://127.0.0.1:8000/api/genes/110609003/fasta', timeout=15)\n"
            "header, seq_str = resp.json()['fasta'].split('\\n', 1)\n"
            "cds = Seq(seq_str.replace('\\n', '').strip())\n"
            "print(f'Length: {len(cds)} bp | GC: {gc_fraction(cds)*100:.2f}% | AA: {len(cds.translate(to_stop=True))}')\n"
            "```\n"
            "- For batch retrieval (up to 200 IDs), `POST /api/genes/batch` with `{\"queries\": [\"MeGBSS1\", \"110628780\"]}`."
        ),
    },
    {
        "id": "code_blast_cli_and_python",
        "category": "programming",
        "title_vi": "Lập trình chạy NCBI BLAST+ CLI và gọi API Local BLAST trên hệ gen sắn GCF_001659605.2",
        "title_en": "NCBI BLAST+ CLI Pipeline and Python API Client for Cassava Genome GCF_001659605.2",
        "keywords": "code blast blastn makeblastdb outfmt e-value bitscore alignment python cli lap trinh so sanh trinh tu",
        "content_vi": (
            "### Lập trình & Dòng lệnh BLAST trên Hệ gen Sắn (*Manihot esculenta v8*)\n\n"
            "**1. Tạo CSDL & chạy NCBI BLAST+ trên dòng lệnh (Bash/PowerShell):**\n"
            "```bash\n"
            "# Tạo BLAST nucleotide DB từ file CDS tham chiếu GCF_001659605.2\n"
            "makeblastdb -in GCF_001659605.2_M.esculenta_v8_cds_from_genomic.fna \\\n"
            "  -dbtype nucl -parse_seqids -out cassava_v8_cds\n\n"
            "# Chạy blastn xuất bảng chuẩn 12 cột (-outfmt 6) lọc E-value <= 1e-10\n"
            "blastn -query query.fasta -db cassava_v8_cds -evalue 1e-10 \\\n"
            "  -max_target_seqs 20 -num_threads 4 \\\n"
            "  -outfmt '6 qseqid sseqid pident length mismatch gapopen qstart qend sstart send evalue bitscore' \\\n"
            "  -out hits.tsv\n"
            "```\n\n"
            "**2. Hoặc gọi trực tiếp Local BLAST của Cassava Hub bằng Python (không cần cài BLAST+):**\n"
            "```python\n"
            "import httpx\n\n"
            "res = httpx.post('http://127.0.0.1:8000/api/genes/blast', json={\n"
            "    'sequence': 'GGTGATGTTCTTGGAGGACTCCCCCCTGCCATGGCCGCAAGAGGGCACCGCGTCATG',\n"
            "    'max_hits': 10,\n"
            "    'e_value_cutoff': 1e-5\n"
            "})\n"
            "for hit in res.json()['hits']:\n"
            "    print(hit['gene_name'], f\"Identity={hit['identity']}%\", f\"E={hit['e_value']}\")\n"
            "```"
        ),
        "content_en": (
            "### NCBI BLAST+ CLI & Cassava Hub Local BLAST Python Client\n\n"
            "```bash\n"
            "makeblastdb -in GCF_001659605.2_M.esculenta_v8_cds_from_genomic.fna -dbtype nucl -out cassava_v8_cds\n"
            "blastn -query query.fasta -db cassava_v8_cds -evalue 1e-10 -outfmt 6 -out hits.tsv\n"
            "```\n"
            "Or call Cassava Hub's built-in Local BLAST endpoint directly via `POST /api/genes/blast` with `{'sequence': '...', 'max_hits': 10}`."
        ),
    },
    {
        "id": "code_primer_design_pcr",
        "category": "programming",
        "title_vi": "Lập trình thiết kế mồi PCR (SantaLucia Tm) và kiểm tra độ đặc hiệu in-silico trên hệ gen sắn",
        "title_en": "Python PCR Primer Design (Nearest-Neighbor Tm) and In-Silico Specificity on Cassava Genome",
        "keywords": "code primer pcr thiet ke moi melting temperature tm santalucia primer3 specificity amplicon python lap trinh",
        "content_vi": (
            "### Lập trình Thiết kế Mồi PCR & Kiểm tra Độ Đặc hiệu *In-silico*\n\n"
            "Đoạn code Python dưới đây gọi trực tiếp thuật toán thiết kế mồi SantaLucia Nearest-Neighbor và kiểm tra đặc hiệu toàn hệ gen (29.735 CDS) của Cassava Hub:\n\n"
            "```python\n"
            "import httpx\n\n"
            "API = 'http://127.0.0.1:8000/api/genes'\n"
            "fasta = httpx.get(f'{API}/110628780/fasta').json()['fasta']  # MePOLD1 / CMD2\n"
            "template = ''.join(fasta.splitlines()[1:])\n\n"
            "# 1. Thiết kế cặp mồi tối ưu\n"
            "primers = httpx.post(f'{API}/design-primers', json={\n"
            "    'sequence': template[:2500],\n"
            "    'productMinSize': 120, 'productMaxSize': 250,\n"
            "    'primerMinSize': 18,  'primerMaxSize': 24, 'primerOptSize': 20,\n"
            "    'primerMinTm': 57.0,  'primerMaxTm': 63.0, 'primerOptTm': 60.0,\n"
            "    'primerMinGC': 40.0,  'primerMaxGC': 60.0, 'maxTmDiff': 2.0,\n"
            "}).json()['matches']\n\n"
            "best = primers[0]\n"
            "# 2. Kiểm tra mồi có bám nhầm gen khác (off-target) trong hệ gen sắn không\n"
            "spec = httpx.post(f'{API}/primer-specificity', json={\n"
            "    'forwardPrimer': best['forward_seq'],\n"
            "    'reversePrimer': best['reverse_seq'],\n"
            "    'targetGeneId': '110628780',\n"
            "}).json()\n"
            "print('Fwd:', best['forward_seq'], 'Rev:', best['reverse_seq'])\n"
            "print('On-target:', spec['on_target_count'], 'Off-target:', spec['off_target_count'])\n"
            "```"
        ),
        "content_en": (
            "### Python PCR Primer Design & Genome-Wide In-Silico Specificity\n\n"
            "```python\n"
            "import httpx\n"
            "API = 'http://127.0.0.1:8000/api/genes'\n"
            "spec = httpx.post(f'{API}/primer-specificity', json={\n"
            "    'forwardPrimer': 'ATGAACCGAAATGGCAACACC',\n"
            "    'reversePrimer': 'CGAGATTGGGAAGTGTACTCG',\n"
            "    'targetGeneId': '110628780'\n"
            "}).json()\n"
            "print(spec['total_amplicons'], spec['on_target_count'], spec['off_target_count'])\n"
            "```"
        ),
    },
    {
        "id": "code_rnaseq_deseq2_gwas_gs",
        "category": "programming",
        "title_vi": "Pipeline phân tích RNA-seq (HISAT2 + R DESeq2) và Chọn lọc hệ gen (Genomic Selection GBLUP/Ridge) cho cây sắn",
        "title_en": "Cassava RNA-seq (HISAT2 + DESeq2) and Genomic Selection (Python Ridge/GBLUP) Code Pipelines",
        "keywords": "code rna-seq deseq2 hisat2 featurecounts R python scikit-learn gwas vcf bcftools genomic selection gblup ridge",
        "content_vi": (
            "### Pipeline Phân tích Biểu hiện Gen RNA-seq & Chọn lọc Hệ gen (Genomic Selection) trên Sắn\n\n"
            "**1. Căn gióng RNA-seq lên hệ gen sắn `GCF_001659605.2` & phân tích khác biệt biểu hiện bằng R `DESeq2`:**\n"
            "```bash\n"
            "fastp -i sample_R1.fq.gz -I sample_R2.fq.gz -o clean_R1.fq.gz -O clean_R2.fq.gz\n"
            "hisat2 -p 8 -x M_esculenta_v8_index -1 clean_R1.fq.gz -2 clean_R2.fq.gz | samtools sort -@ 4 -o sample.bam\n"
            "featureCounts -T 8 -p -a GCF_001659605.2_genomic.gtf -o counts.txt *.bam\n"
            "```\n"
            "```r\n"
            "library(DESeq2)\n"
            "dds <- DESeqDataSetFromMatrix(countData = counts, colData = meta, design = ~ condition)\n"
            "dds <- DESeq(dds)\n"
            "res <- subset(results(dds, alpha = 0.05), padj < 0.05 & abs(log2FoldChange) >= 1.0)\n"
            "```\n\n"
            "**2. Dự đoán giá trị giống (GEBV) bằng Python `scikit-learn` (Ridge / GBLUP trên ma trận chỉ thị SNP 0/1/2):**\n"
            "```python\n"
            "import numpy as np\n"
            "from sklearn.linear_model import RidgeCV\n"
            "from sklearn.model_selection import KFold, cross_val_score\n\n"
            "# X_snp: (n_clones, n_markers) ma trận kiểu gen {0, 1, 2}; y: năng suất hoặc % chất khô\n"
            "model = RidgeCV(alphas=np.logspace(0, 5, 30))\n"
            "cv = KFold(n_splits=5, shuffle=True, random_state=42)\n"
            "r2_scores = cross_val_score(model, X_snp, y, cv=cv, scoring='r2')\n"
            "model.fit(X_snp, y)\n"
            "gebv = model.predict(X_new_seedlings)  # Chọn các dòng con lai có GEBV cao nhất\n"
            "```"
        ),
        "content_en": (
            "### Cassava RNA-seq (`HISAT2` + `DESeq2`) & Genomic Selection (`scikit-learn` RidgeCV)\n\n"
            "```python\n"
            "import numpy as np\n"
            "from sklearn.linear_model import RidgeCV\n\n"
            "# X_snp: (n_clones, n_markers) genotype matrix {0, 1, 2}; y: root yield or % dry matter\n"
            "gs_model = RidgeCV(alphas=np.logspace(0, 5, 30)).fit(X_snp, y)\n"
            "gebv = gs_model.predict(X_candidate_clones)\n"
            "```\n"
            "For RNA-seq against `GCF_001659605.2`, align trimmed reads with `hisat2`, count with `featureCounts`, and filter DEGs in `DESeq2` (`padj < 0.05`, `|log2FC| >= 1`)."
        ),
    },
]

# --- 3. Labeled Utterances for Multinomial Logistic Softmax Intent Classifier ---
INTENT_TRAINING_SAMPLES: list[tuple[str, str]] = [
    # greeting
    ("xin chào bạn", "greeting"), ("chào bot", "greeting"), ("bạn là ai giúp được gì", "greeting"),
    ("hello assistant", "greeting"), ("hi who are you", "greeting"), ("hướng dẫn sử dụng chatbot", "greeting"),
    # variety_compare
    ("so sánh giống KM94 và HN5", "variety_compare"), ("KM140 và KM419 khác nhau thế nào", "variety_compare"),
    ("so sánh năng suất tinh bột KM94 với Rayong 9", "variety_compare"), ("compare KM94 and KU50", "variety_compare"),
    ("difference between HN1 vs HN3", "variety_compare"), ("đối chiếu giống HLS11 và KM505", "variety_compare"),
    # variety_recommend
    ("giống sắn nào kháng bệnh khảm lá tốt nhất", "variety_recommend"), ("top giống sắn năng suất cao nhất", "variety_recommend"),
    ("những giống sắn nhiều tinh bột nhất hiện nay", "variety_recommend"), ("gợi ý giống sắn ăn tươi ít độc HCN", "variety_recommend"),
    ("which cassava varieties are resistant to CMD", "variety_recommend"), ("best high starch cassava varieties", "variety_recommend"),
    ("recommend high yield cassava cultivars", "variety_recommend"), ("ở Tây Ninh nên trồng giống sắn nào", "variety_recommend"),
    # variety_detail
    ("giống sắn KM94 có năng suất bao nhiêu", "variety_detail"), ("thông tin chi tiết giống HN5", "variety_detail"),
    ("nguồn gốc và hàm lượng tinh bột của KM140", "variety_detail"), ("giống Rayong 9 có luộc ăn được không", "variety_detail"),
    ("tell me about variety KM419", "variety_detail"), ("starch content and yield of KU50", "variety_detail"),
    # disease_qa
    ("triệu chứng và cách phòng trừ bệnh khảm lá sắn CMD", "disease_qa"), ("bệnh chổi rồng nguyên nhân do nấm gì", "disease_qa"),
    ("lá sắn bị xoăn vàng biến dạng lùn còi là bệnh gì", "disease_qa"), ("bệnh bạc lá vi khuẩn CBB lây qua đường nào", "disease_qa"),
    ("cách diệt rệp sáp bột hồng bằng ong ký sinh Anagyrus lopezi", "disease_qa"), ("củ sắn bị thối nhũn đen ở đất ngập úng", "disease_qa"),
    ("cassava witches broom Ceratobasidium management", "disease_qa"), ("symptoms of cassava brown streak disease CBSD", "disease_qa"),
    # agronomy_howto
    ("kỹ thuật trồng sắn đúng thời vụ và mật độ", "agronomy_howto"), ("quy trình bón phân NPK để sắn đạt năng suất cao", "agronomy_howto"),
    ("cách chống xói mòn đất dốc trồng xen lạc đậu", "agronomy_howto"), ("công thức cân Reimann tính tỷ trọng chữ bột sắn", "agronomy_howto"),
    ("sinh lý 4 giai đoạn sinh trưởng và chịu hạn của cây sắn", "agronomy_howto"), ("cần bao nhiêu hom giống cho 2 ha sắn", "agronomy_howto"),
    ("balanced NPK potassium fertilization for cassava", "agronomy_howto"), ("Reimann balance specific gravity dry matter formula", "agronomy_howto"),
    # postharvest_safety
    ("hiện tượng chỉ xanh thối sinh lý sau thu hoạch PPD là gì", "postharvest_safety"), ("ăn sắn sống có bị ngộ độc HCN không", "postharvest_safety"),
    ("ngưỡng an toàn HCN của FAO WHO trong bột sắn là bao nhiêu", "postharvest_safety"), ("cách ủ chua lá sắn bã sắn làm thức ăn chăn nuôi", "postharvest_safety"),
    ("cách bảo quản củ sắn tươi và hom giống qua mùa khô", "postharvest_safety"), ("cassava cyanide detoxification and FAO limit 10 mg/kg", "postharvest_safety"),
    # gene_genomics
    ("gen MeGBSS1 có chức năng gì trong tổng hợp tinh bột", "gene_genomics"), ("locus kháng khảm lá CMD2 MePOLD1 nằm trên nhiễm sắc thể nào", "gene_genomics"),
    ("tra cứu mã gen LOC110609003 và LOC110628780", "gene_genomics"), ("hệ gen tham chiếu Manihot esculenta v8 có bao nhiêu gen", "gene_genomics"),
    ("họ gen vận chuyển đường MeSWEET10a và kháng bệnh bạc lá", "gene_genomics"), ("gen CYP79D1 CYP79D2 UGT85K4 tổng hợp linamarin", "gene_genomics"),
    ("có bao nhiêu gen thuộc họ kháng bệnh NBS-LRR ở sắn", "gene_genomics"), ("function of MeGBSS1 and CMD2 locus on chromosome 12", "gene_genomics"),
    # bioinfo_programming
    ("viết code Python Biopython phân tích trình tự FASTA tính GC gen sắn", "bioinfo_programming"),
    ("hướng dẫn chạy lệnh blastn makeblastdb và gọi API BLAST bằng Python", "bioinfo_programming"),
    ("viết script Python thiết kế mồi PCR và kiểm tra độ đặc hiệu primer", "bioinfo_programming"),
    ("pipeline phân tích RNA-seq HISAT2 DESeq2 và Genomic Selection GBLUP", "bioinfo_programming"),
    ("write Python code to fetch FASTA and run BLAST via Cassava Hub API", "bioinfo_programming"),
    ("R DESeq2 script and scikit-learn genomic selection for cassava", "bioinfo_programming"),
    # literature_news
    ("các bài báo nghiên cứu khoa học mới nhất về tinh bột sắn", "literature_news"),
    ("tài liệu hội thảo sắn châu Á và sổ tay CIAT trong thư viện", "literature_news"),
    ("recent peer-reviewed research papers and publications on cassava", "literature_news"),
]


def _as_text(val: Any, lang: str = "vi") -> str:
    if isinstance(val, dict):
        return clean_text(val.get(lang) or val.get("en") or val.get("vi") or "")
    return clean_text(val)


def sanitize_qa_cache() -> int:
    """Remove pre-guardrail or unsafe legacy answers from qa_cache.db."""
    qa_db = Path(os.getenv("QA_DB_PATH", "").strip() or (BACKEND_DIR / "qa_cache.db"))
    if not qa_db.exists():
        return 0
    with closing(sqlite3.connect(str(qa_db))) as conn, conn:
        cur = conn.execute(
            "DELETE FROM qa_cache WHERE timestamp < '2026-12-01' "
            "OR LOWER(answer) LIKE '%benomyl%' OR LOWER(answer) LIKE '%carbendazim%' "
            "OR LOWER(answer) LIKE '%paraquat%'"
        )
        return cur.rowcount


def build_corpus() -> dict[str, Any]:
    vi_varieties = load_js_export(FRONTEND_DATA / "cassavaVarieties.js", ["cassavaVarieties"])["cassavaVarieties"]
    en_varieties = load_js_export(FRONTEND_DATA / "cassavaVarieties_en.js", ["cassavaVarieties"])["cassavaVarieties"]
    vi_diseases = load_js_export(FRONTEND_DATA / "cassavaDiseases.js", ["cassavaDiseases"])["cassavaDiseases"]
    en_diseases = load_js_export(FRONTEND_DATA / "cassavaDiseases_en.js", ["cassavaDiseases"])["cassavaDiseases"]
    genomics_groups = load_js_export(FRONTEND_DATA / "genomicsReferences.js", ["GENOMICS_REFERENCES"])["GENOMICS_REFERENCES"]
    var_sources = load_js_export(FRONTEND_DATA / "varietySources.js", ["SOURCE_DOCS", "VARIETY_EVIDENCE"])
    docs_json = json.loads((FRONTEND_DATA / "documents.json").read_text(encoding="utf-8"))

    source_docs = var_sources.get("SOURCE_DOCS", {})
    variety_evidence = var_sources.get("VARIETY_EVIDENCE", {})

    en_var_map = {v["id"]: v for v in en_varieties}
    en_dis_map = {d["id"]: d for d in en_diseases}

    varieties = []
    for v in vi_varieties:
        ev = en_var_map.get(v["id"], v)
        y_min, y_max = parse_number_range(v.get("yield", ""))
        s_min, s_max = parse_number_range(v.get("starch", ""))

        ev_record = variety_evidence.get(str(v["id"])) or variety_evidence.get(v["id"]) or {}
        trials_vi, trials_en = [], []
        for tr in (ev_record.get("trials") or [])[:6]:
            p_vi = _as_text(tr.get("place"), "vi")
            p_en = _as_text(tr.get("place"), "en")
            yrs = clean_text(tr.get("years", ""))
            metrics_vi, metrics_en = [], []
            if tr.get("yield") is not None:
                metrics_vi.append(f"{tr['yield']} tấn/ha")
                metrics_en.append(f"{tr['yield']} t/ha")
            if tr.get("starch") is not None:
                metrics_vi.append(f"{tr['starch']}% tinh bột")
                metrics_en.append(f"{tr['starch']}% starch")
            if tr.get("dm") is not None:
                metrics_vi.append(f"{tr['dm']}% chất khô")
                metrics_en.append(f"{tr['dm']}% DM")
            if metrics_vi:
                trials_vi.append(f"{p_vi} ({yrs}): {', '.join(metrics_vi)}")
                trials_en.append(f"{p_en} ({yrs}): {', '.join(metrics_en)}")

        cite_titles = []
        for skey in (ev_record.get("sources") or [])[:3]:
            sdoc = source_docs.get(skey)
            if sdoc:
                cite_titles.append(f"{clean_text(sdoc.get('authors'))} — {clean_text(sdoc.get('title'))}")

        varieties.append({
            "id": v["id"],
            "name": clean_text(v["name"]),
            "name_en": clean_text(ev.get("name", v["name"])),
            "origin_vi": clean_text(v.get("origin", "")),
            "origin_en": clean_text(ev.get("origin", "")),
            "creator_vi": clean_text(v.get("creator", "")),
            "creator_en": clean_text(ev.get("creator", "")),
            "year": clean_text(v.get("year", "")),
            "yield_str": clean_text(v.get("yield", "")),
            "yield_min": y_min,
            "yield_max": y_max,
            "starch_str": clean_text(v.get("starch", "")),
            "starch_min": s_min,
            "starch_max": s_max,
            "characteristics_vi": clean_text(v.get("characteristics", "")),
            "characteristics_en": clean_text(ev.get("characteristics", "")),
            "trials_vi": trials_vi,
            "trials_en": trials_en,
            "citations": cite_titles,
        })

    diseases = []
    for d in vi_diseases:
        ed = en_dis_map.get(d["id"], d)
        diseases.append({
            "id": d["id"],
            "name_vi": clean_text(d["name"]),
            "name_en": clean_text(ed.get("name", d["name"])),
            "scientific_name": clean_text(d.get("scientificName", "")),
            "category_vi": clean_text(d.get("category", "")),
            "category_en": clean_text(ed.get("category", "")),
            "pathogen_vi": clean_text(d.get("pathogen", "")),
            "pathogen_en": clean_text(ed.get("pathogen", "")),
            "symptoms_vi": clean_text(d.get("symptoms", "")),
            "symptoms_en": clean_text(ed.get("symptoms", "")),
            "epidemiology_vi": clean_text(d.get("epidemiology", "")),
            "epidemiology_en": clean_text(ed.get("epidemiology", "")),
            "management_vi": clean_text(d.get("management", "")),
            "management_en": clean_text(ed.get("management", "")),
        })

    genomics_refs = []
    for group in genomics_groups:
        gid = clean_text(group.get("id", "reference"))
        for idx, item in enumerate(group.get("items", []), 1):
            genomics_refs.append({
                "id": f"gref_{gid}_{idx}",
                "group": gid,
                "title": clean_text(item.get("title", "")),
                "source": clean_text(item.get("source", "")),
                "url": clean_text(item.get("url", "")),
                "note_vi": clean_text(item.get("note", {}).get("vi", "")),
                "note_en": clean_text(item.get("note", {}).get("en", "")),
            })

    publications, chapters = [], []
    seen_chapters: set[str] = set()
    for pub in docs_json.get("publications", []):
        pub_id = clean_text(pub.get("id", ""))
        pub_year = pub.get("year")
        pub_title_vi = _as_text(pub.get("title_vi") or pub.get("title"), "vi")
        pub_title_en = _as_text(pub.get("title_en") or pub.get("title"), "en")
        pub_topics = [clean_text(t) for t in (pub.get("topics") or [])]
        pub_countries = [clean_text(c) for c in (pub.get("countries") or [])]

        parts_summary = []
        for idx, part in enumerate(pub.get("parts") or [], 1):
            ptitle = _as_text(part.get("title"), "vi")
            pauth = _as_text(part.get("authors"), "vi")
            psec = _as_text(part.get("section"), "vi")
            if ptitle:
                dedup_key = strip_accents(f"{pub_id}:{ptitle}").lower()
                if dedup_key in seen_chapters:
                    continue
                seen_chapters.add(dedup_key)
                parts_summary.append(f"{ptitle} ({pauth})" if pauth else ptitle)
                chapters.append({
                    "id": clean_text(part.get("id") or f"{pub_id}_p{idx}"),
                    "pub_id": pub_id,
                    "pub_title_vi": pub_title_vi,
                    "pub_title_en": pub_title_en,
                    "year": pub_year,
                    "title": ptitle,
                    "authors": pauth,
                    "section": psec,
                    "topics": pub_topics,
                    "countries": pub_countries,
                })
        publications.append({
            "id": pub_id,
            "type": clean_text(pub.get("type", "")),
            "year": pub_year,
            "title_vi": pub_title_vi,
            "title_en": pub_title_en,
            "authors": _as_text(pub.get("authors"), "vi"),
            "topics": pub_topics,
            "countries": pub_countries,
            "parts_preview": "; ".join(parts_summary[:12]),
            "parts_count": len(pub.get("parts") or []),
        })

    # Harvest & clean peer-reviewed research articles from research_news.json
    news_articles = []
    news_path = BACKEND_DIR / "research_news.json"
    if news_path.exists():
        raw_news = json.loads(news_path.read_text(encoding="utf-8"))
        seen_titles: set[str] = set()
        for art in raw_news.get("articles", []):
            title = clean_text(art.get("title", ""))
            if not title:
                continue
            key = strip_accents(title).lower()[:90]
            if key in seen_titles:
                continue
            seen_titles.add(key)
            news_articles.append({
                "id": clean_text(art.get("id", "")),
                "title": title,
                "summary": clean_text(art.get("summary", "")),
                "authors": clean_text(art.get("authors", "")),
                "journal": clean_text(art.get("journal", "")),
                "published": clean_text(art.get("published", "")),
                "topic": clean_text(art.get("topic", "")),
                "url": clean_text(art.get("url", "")),
            })

    gene_families, chromosomes = _mine_genomics_databases()

    return {
        "version": 3,
        "varieties": varieties,
        "diseases": diseases,
        "genomics_references": genomics_refs,
        "publications": publications,
        "chapters": chapters,
        "research_articles": news_articles,
        "gene_families": gene_families,
        "chromosomes": chromosomes,
        "curated": CURATED_KNOWLEDGE,
    }


def _mine_genomics_databases() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    gene_db = Path(os.getenv("GENE_DB_PATH", "").strip() or (BACKEND_DIR / "gene_cache.db"))
    if not gene_db.exists():
        return [], []

    family_specs = [
        ("fam_starch", "Họ gen tổng hợp & chuyển hóa tinh bột (Starch & Sucrose)",
         "Starch & Sucrose Biosynthesis Gene Family",
         "starch synthase|amylose|glucan|sucrose synthase|ADP-glucose|isoamylase|pullulanase",
         "tinh bot starch synthase amylose sucrose glucan gbss sbe agpase"),
        ("fam_disease_resistance", "Họ gen kháng bệnh thực vật (Disease Resistance / NBS-LRR / WRKY)",
         "Plant Disease Resistance (NBS-LRR / R-genes / WRKY) Family",
         "disease resistance|TMV resistance|pathogenesis-related|LRR receptor|WRKY",
         "khang benh disease resistance nbs lrr r-gene wrky pathogenesis immunity"),
        ("fam_drought_stress", "Họ gen chống chịu hạn & stress phi sinh học (Drought / Heat / ABA)",
         "Drought, Heat & Abiotic Stress Response Genes",
         "dehydration|drought|heat shock|late embryogenesis|DREB|abscisic acid|aquaporin",
         "chiu han drought heat shock stress phi sinh hoc aba dreb aquaporin lea"),
        ("fam_sugar_transporter", "Họ gen vận chuyển đường (SWEET / Sugar Transporters)",
         "Sugar Transporter (SWEET / SUT / STP) Gene Family",
         "bidirectional sugar transporter|SWEET|sucrose transport|sugar transport",
         "van chuyen duong sugar transporter sweet sucrose phloem sink"),
        ("fam_cyanogenesis", "Họ gen tổng hợp & phân giải Cyanogenic (HCN / Cytochrome P450 / UGT)",
         "Cyanogenic Glucoside, Cytochrome P450 & UDP-Glucosyltransferase Family",
         "cytochrome P450|linamarase|beta-glucosidase|hydroxynitrile|UDP-glycosyltransferase",
         "doc to hcn cyanide linamarin cytochrome p450 cyp79d1 cyp79d2 ugt85k4 glucosidase"),
        ("fam_photosynthesis", "Họ gen quang hợp & cố định carbon (Photosynthesis / RuBisCO / PEPC)",
         "Photosynthesis, PEPC & Carbon Fixation Gene Family",
         "photosystem|chlorophyll a-b binding|ribulose bisphosphate|phosphoenolpyruvate carboxylase",
         "quang hop photosynthesis chlorophyll rubisco pepc c3 c4 carbon fixation"),
        ("fam_ros_ppd", "Họ gen chống oxy hóa liên quan thối sinh lý sau thu hoạch (Catalase / SOD / Peroxidase)",
         "Antioxidant & PPD-Related Gene Family (Catalase / SOD / Peroxidase)",
         "catalase|superoxide dismutase|ascorbate peroxidase|glutathione peroxidase",
         "chong oxy hoa antioxidant ppd chi xanh catalase superoxide dismutase peroxidase ros"),
        ("fam_transcription_factors", "Họ nhân tố phiên mã điều hòa sinh trưởng (MYB / NAC / bHLH / ERF)",
         "Major Transcription Factors (MYB / NAC / bHLH / AP2-ERF)",
         "transcription factor MYB|NAC domain|transcription factor bHLH|ethylene-responsive transcription",
         "nhan to phien ma transcription factor myb nac bhlh erf ap2 dieu hoa gen"),
    ]

    families, chromosomes = [], []
    with closing(sqlite3.connect(str(gene_db))) as conn:
        for fid, title_vi, title_en, pattern, kw in family_specs:
            terms = [t.strip() for t in pattern.split("|") if t.strip()]
            where = " OR ".join("LOWER(description) LIKE ?" for _ in terms)
            params = [f"%{t.lower()}%" for t in terms]
            total = conn.execute(f"SELECT COUNT(*) FROM gene_summary_cache WHERE {where}", params).fetchone()[0]
            samples = conn.execute(
                f"SELECT uid, name, chromosome, description FROM gene_summary_cache WHERE {where} LIMIT 6",
                params,
            ).fetchall()
            if total > 0:
                families.append({
                    "id": fid,
                    "title_vi": title_vi,
                    "title_en": title_en,
                    "keywords": kw,
                    "count": total,
                    "samples": [
                        {"uid": clean_text(s[0]), "name": clean_text(s[1]), "chromosome": clean_text(s[2]), "description": clean_text(s[3])}
                        for s in samples
                    ],
                })

        for chr_num in range(1, 19):
            c_str = str(chr_num)
            cnt = conn.execute("SELECT COUNT(*) FROM gene_summary_cache WHERE chromosome = ?", (c_str,)).fetchone()[0]
            notable = conn.execute(
                "SELECT uid, name, description FROM gene_summary_cache "
                "WHERE chromosome = ? AND description NOT LIKE 'uncharacterized%' LIMIT 5",
                (c_str,),
            ).fetchall()
            if cnt > 0:
                chromosomes.append({
                    "chromosome": c_str,
                    "gene_count": cnt,
                    "samples": [{"uid": clean_text(r[0]), "name": clean_text(r[1]), "description": clean_text(r[2])} for r in notable],
                })

    return families, chromosomes


def _corpus_to_documents(corpus: dict[str, Any]) -> list[dict[str, Any]]:
    docs: list[dict[str, Any]] = []

    for v in corpus.get("varieties", []):
        trials_txt = " ".join(v.get("trials_vi", []) + v.get("trials_en", []))
        search_text = " ".join([
            v["name"], v["name_en"], v["origin_vi"], v["origin_en"],
            v["creator_vi"], v["year"], f"nang suat {v['yield_str']} tan/ha",
            f"tinh bot {v['starch_str']}%", v["characteristics_vi"], v["characteristics_en"],
            trials_txt,
        ])
        docs.append({
            "doc_id": f"variety:{v['id']}",
            "kind": "variety",
            "entity_id": str(v["id"]),
            "title_vi": v["name"],
            "title_en": v["name_en"],
            "search_text": f"{search_text} {expand_synonyms(search_text)}",
            "payload": v,
        })

    for d in corpus.get("diseases", []):
        search_text = " ".join([
            d["name_vi"], d["name_en"], d["scientific_name"],
            d["category_vi"], d["category_en"], d["pathogen_vi"], d["pathogen_en"],
            d["symptoms_vi"], d["symptoms_en"], d["epidemiology_vi"], d["management_vi"],
        ])
        docs.append({
            "doc_id": f"disease:{d['id']}",
            "kind": "disease",
            "entity_id": str(d["id"]),
            "title_vi": d["name_vi"],
            "title_en": d["name_en"],
            "search_text": f"{search_text} {expand_synonyms(search_text)}",
            "payload": d,
        })

    for c in corpus.get("curated", []):
        search_text = " ".join([c["title_vi"], c["title_en"], c.get("keywords", ""), c["content_vi"], c["content_en"]])
        docs.append({
            "doc_id": f"curated:{c['id']}",
            "kind": "curated",
            "entity_id": c["id"],
            "title_vi": c["title_vi"],
            "title_en": c["title_en"],
            "search_text": f"{search_text} {expand_synonyms(search_text)}",
            "payload": c,
        })

    for fam in corpus.get("gene_families", []):
        sample_txt = " ".join(f"{s['name']} {s['uid']} {s['description']}" for s in fam.get("samples", []))
        search_text = " ".join([fam["title_vi"], fam["title_en"], fam.get("keywords", ""), sample_txt])
        docs.append({
            "doc_id": f"gene_family:{fam['id']}",
            "kind": "gene_family",
            "entity_id": fam["id"],
            "title_vi": fam["title_vi"],
            "title_en": fam["title_en"],
            "search_text": f"{search_text} {expand_synonyms(search_text)}",
            "payload": fam,
        })

    for ch_info in corpus.get("chromosomes", []):
        c_num = ch_info["chromosome"]
        sample_txt = " ".join(f"{s['name']} {s['uid']} {s['description']}" for s in ch_info.get("samples", []))
        search_text = f"nhiem sac the so {c_num} chromosome {c_num} chr{c_num} {ch_info['gene_count']} genes {sample_txt}"
        docs.append({
            "doc_id": f"chromosome:{c_num}",
            "kind": "chromosome",
            "entity_id": c_num,
            "title_vi": f"Nhiễm sắc thể số {c_num} (Manihot esculenta v8 — {ch_info['gene_count']:,} gen)",
            "title_en": f"Chromosome {c_num} (Manihot esculenta v8 — {ch_info['gene_count']:,} genes)",
            "search_text": search_text,
            "payload": ch_info,
        })

    for g in corpus.get("genomics_references", []):
        search_text = " ".join([g["title"], g["source"], g["note_vi"], g["note_en"], g["group"]])
        docs.append({
            "doc_id": f"genomics_ref:{g['id']}",
            "kind": "genomics_ref",
            "entity_id": g["id"],
            "title_vi": g["title"],
            "title_en": g["title"],
            "search_text": f"{search_text} {expand_synonyms(search_text)}",
            "payload": g,
        })

    for art in corpus.get("research_articles", []):
        search_text = " ".join([art["title"], art["summary"], art["authors"], art["journal"], art["topic"], art["published"]])
        docs.append({
            "doc_id": f"article:{art['id']}",
            "kind": "article",
            "entity_id": art["id"],
            "title_vi": art["title"],
            "title_en": art["title"],
            "search_text": f"{search_text} {expand_synonyms(search_text)}",
            "payload": art,
        })

    for p in corpus.get("publications", []):
        search_text = " ".join([
            p["title_vi"], p["title_en"], p["authors"], str(p.get("year") or ""),
            " ".join(p.get("topics") or []), " ".join(p.get("countries") or []), p.get("parts_preview", ""),
        ])
        docs.append({
            "doc_id": f"publication:{p['id']}",
            "kind": "publication",
            "entity_id": str(p["id"]),
            "title_vi": p["title_vi"],
            "title_en": p["title_en"],
            "search_text": f"{search_text} {expand_synonyms(search_text)}",
            "payload": p,
        })

    for ch in corpus.get("chapters", []):
        search_text = " ".join([
            ch["title"], ch.get("authors", ""), ch.get("section", ""),
            ch.get("pub_title_vi", ""), ch.get("pub_title_en", ""),
            str(ch.get("year") or ""), " ".join(ch.get("topics") or []),
        ])
        docs.append({
            "doc_id": f"chapter:{ch['id']}",
            "kind": "chapter",
            "entity_id": str(ch["id"]),
            "title_vi": ch["title"],
            "title_en": ch["title"],
            "search_text": f"{search_text} {expand_synonyms(search_text)}",
            "payload": ch,
        })

    return docs


# --- 4. Machine Learning Trainers (TF-IDF + Truncated SVD LSA + Softmax Intent Classifier) ---
def _train_intent_classifier(vocab_index: dict[str, int], idf_vec: np.ndarray) -> tuple[list[str], np.ndarray, np.ndarray, float]:
    """Train an L2-regularized Multinomial Logistic Softmax classifier via vectorized gradient descent."""
    classes = sorted({label for _, label in INTENT_TRAINING_SAMPLES})
    cls_to_idx = {c: i for i, c in enumerate(classes)}
    n_samples = len(INTENT_TRAINING_SAMPLES)
    n_vocab = len(vocab_index)
    n_classes = len(classes)

    X = np.zeros((n_samples, n_vocab), dtype=np.float32)
    y = np.zeros(n_samples, dtype=np.int64)

    for row_idx, (utterance, label) in enumerate(INTENT_TRAINING_SAMPLES):
        y[row_idx] = cls_to_idx[label]
        expanded = f"{utterance} {expand_synonyms(utterance)}"
        tf = Counter(extract_features(expanded, include_char_ngrams=True))
        for term, cnt in tf.items():
            col = vocab_index.get(term)
            if col is not None:
                X[row_idx, col] = (1.0 + math.log(cnt)) * idf_vec[col]
        norm = float(np.linalg.norm(X[row_idx]))
        if norm > 0:
            X[row_idx] /= norm

    Y_onehot = np.eye(n_classes, dtype=np.float32)[y]
    W = np.zeros((n_classes, n_vocab), dtype=np.float32)
    b = np.zeros(n_classes, dtype=np.float32)

    lr = 4.5
    reg = 1e-3
    for _ in range(380):
        logits = X @ W.T + b
        logits -= logits.max(axis=1, keepdims=True)
        exp_l = np.exp(logits)
        probs = exp_l / exp_l.sum(axis=1, keepdims=True)
        diff = (probs - Y_onehot) / n_samples
        grad_W = diff.T @ X + reg * W
        grad_b = diff.sum(axis=0)
        W -= lr * grad_W
        b -= lr * grad_b

    preds = (X @ W.T + b).argmax(axis=1)
    train_acc = float((preds == y).mean())
    return classes, W.astype(np.float32), b.astype(np.float32), train_acc


def train_database(corpus: dict[str, Any], db_path: Path, vec_path: Path | None = None) -> dict[str, Any]:
    """Train hybrid BM25 + Word/Char TF-IDF + SVD LSA semantic vectors + Softmax Intent Classifier."""
    if vec_path is None:
        vec_path = db_path.with_name("local_ai_vectors.npz")

    docs = _corpus_to_documents(corpus)
    n_docs = len(docs)
    doc_features = [extract_features(d["search_text"], include_char_ngrams=True) for d in docs]

    # Ensure intent-training vocabulary terms are also represented
    intent_features = [
        extract_features(f"{u} {expand_synonyms(u)}", include_char_ngrams=True)
        for u, _ in INTENT_TRAINING_SAMPLES
    ]

    df: Counter[str] = Counter()
    for feats in doc_features:
        for t in set(feats):
            df[t] += 1

    # Filter extremely rare noisy char n-grams while keeping all meaningful lexical/intent tokens
    intent_vocab = {t for feats in intent_features for t in feats}
    kept_terms = sorted(
        t for t, freq in df.items()
        if (not t.startswith("#")) or freq >= 2 or t in intent_vocab
    )
    for t in sorted(intent_vocab):
        if t not in df:
            kept_terms.append(t)

    vocab_index = {term: idx for idx, term in enumerate(kept_terms)}
    n_vocab = len(vocab_index)
    idf_vec = np.array(
        [math.log((n_docs + 1.0) / (df.get(term, 0) + 1.0)) + 1.0 for term in kept_terms],
        dtype=np.float32,
    )

    # Build L2-normalized TF-IDF matrix (n_docs x n_vocab)
    tfidf_matrix = np.zeros((n_docs, n_vocab), dtype=np.float32)
    for row_idx, feats in enumerate(doc_features):
        tf = Counter(feats)
        for term, cnt in tf.items():
            col = vocab_index.get(term)
            if col is not None:
                tfidf_matrix[row_idx, col] = (1.0 + math.log(cnt)) * idf_vec[col]
        norm = float(np.linalg.norm(tfidf_matrix[row_idx]))
        if norm > 0:
            tfidf_matrix[row_idx] /= norm

    # Compute Truncated SVD (Latent Semantic Analysis, k=96) for dense semantic retrieval
    k_dim = min(96, n_docs - 1, n_vocab - 1)
    u_mat, s_vals, vt_mat = np.linalg.svd(tfidf_matrix, full_matrices=False)
    doc_lsa = (u_mat[:, :k_dim] * s_vals[:k_dim]).astype(np.float32)
    lsa_norms = np.linalg.norm(doc_lsa, axis=1, keepdims=True)
    lsa_norms[lsa_norms == 0] = 1.0
    doc_lsa /= lsa_norms
    lsa_components = vt_mat[:k_dim, :].astype(np.float32)  # (k_dim, n_vocab)

    # Train Multinomial Logistic Softmax Intent Classifier
    intent_classes, intent_W, intent_b, intent_acc = _train_intent_classifier(vocab_index, idf_vec)

    # Store sparse CSR representation of tfidf_matrix in .npz so loading is instant (<30ms) & compact
    nz_rows, nz_cols = np.nonzero(tfidf_matrix)
    nz_vals = tfidf_matrix[nz_rows, nz_cols].astype(np.float32)
    row_counts = np.bincount(nz_rows, minlength=n_docs)
    indptr = np.zeros(n_docs + 1, dtype=np.int32)
    np.cumsum(row_counts, out=indptr[1:])

    vec_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        str(vec_path),
        vocab=np.array(kept_terms),
        doc_ids=np.array([d["doc_id"] for d in docs]),
        idf=idf_vec,
        csr_data=nz_vals,
        csr_indices=nz_cols.astype(np.int32),
        csr_indptr=indptr,
        doc_lsa=doc_lsa,
        lsa_components=lsa_components,
        intent_classes=np.array(intent_classes),
        intent_W=intent_W,
        intent_b=intent_b,
    )

    # Populate SQLite FTS5 BM25 database
    db_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = db_path.with_suffix(".db.tmp")
    if tmp_path.exists():
        tmp_path.unlink()

    with closing(sqlite3.connect(str(tmp_path))) as conn, conn:
        conn.executescript(
            """
            CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE kb_docs (
                doc_id TEXT PRIMARY KEY,
                kind TEXT NOT NULL,
                entity_id TEXT NOT NULL,
                title_vi TEXT NOT NULL,
                title_en TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );
            CREATE VIRTUAL TABLE kb_fts USING fts5(
                doc_id UNINDEXED,
                kind UNINDEXED,
                title,
                body,
                tokenize = 'unicode61 remove_diacritics 2'
            );
            """
        )
        conn.executemany(
            "INSERT INTO kb_docs (doc_id, kind, entity_id, title_vi, title_en, payload_json) VALUES (?, ?, ?, ?, ?, ?)",
            [
                (d["doc_id"], d["kind"], d["entity_id"], d["title_vi"], d["title_en"], json.dumps(d["payload"], ensure_ascii=False))
                for d in docs
            ],
        )
        conn.executemany(
            "INSERT INTO kb_fts (doc_id, kind, title, body) VALUES (?, ?, ?, ?)",
            [(d["doc_id"], d["kind"], f"{d['title_vi']} {d['title_en']}", d["search_text"]) for d in docs],
        )

        stats = {
            "total_documents": n_docs,
            "varieties": len(corpus.get("varieties", [])),
            "diseases": len(corpus.get("diseases", [])),
            "research_articles": len(corpus.get("research_articles", [])),
            "genomics_references": len(corpus.get("genomics_references", [])),
            "publications": len(corpus.get("publications", [])),
            "chapters": len(corpus.get("chapters", [])),
            "gene_families": len(corpus.get("gene_families", [])),
            "chromosomes": len(corpus.get("chromosomes", [])),
            "curated_topics": len(corpus.get("curated", [])),
            "vocabulary_size": n_vocab,
            "lsa_dimensions": k_dim,
            "intent_classes": len(intent_classes),
            "intent_train_accuracy_pct": int(round(intent_acc * 100)),
        }
        conn.executemany("INSERT INTO meta (key, value) VALUES (?, ?)", [(k, str(v)) for k, v in stats.items()])

    if db_path.exists():
        db_path.unlink()
    tmp_path.replace(db_path)
    return stats


def main() -> None:
    removed = sanitize_qa_cache()
    if removed:
        print(f"Cleaned {removed} legacy/unverified entries from qa_cache.db")

    print("Harvesting & cleaning multi-source cassava datasets...")
    corpus = build_corpus()
    CORPUS_PATH.parent.mkdir(parents=True, exist_ok=True)
    CORPUS_PATH.write_text(json.dumps(corpus, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved cleaned corpus to {CORPUS_PATH}")

    print("Training Hybrid BM25 + Word/Char TF-IDF + SVD LSA (96-dim) + Softmax Intent Classifier...")
    stats = train_database(corpus, DEFAULT_DB_PATH, DEFAULT_VEC_PATH)
    print("Training complete:", json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
