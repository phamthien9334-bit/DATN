"""Build and train the 100% offline Cassava Hub Local AI knowledge base and TF-IDF/BM25 index.

Usage:
    python scripts/train_local_ai.py

Reads all structured knowledge from the website:
  - frontend/src/data/cassavaVarieties.js & cassavaVarieties_en.js
  - frontend/src/data/cassavaDiseases.js & cassavaDiseases_en.js
  - frontend/src/data/genomicsReferences.js
  - frontend/src/data/documents.json
  - Curated scientific genomics, agronomy, and food/IPM safety cards

Outputs:
  - backend/data/knowledge_corpus.json   (portable JSON corpus committed to repo)
  - backend/local_ai_kb.db               (trained SQLite FTS5 BM25 + TF-IDF index)
"""

from __future__ import annotations

import json
import math
import os
import re
import sqlite3
import subprocess
import sys
import unicodedata
from collections import Counter
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
FRONTEND_DATA = ROOT / "frontend" / "src" / "data"
CORPUS_PATH = BACKEND_DIR / "data" / "knowledge_corpus.json"
DEFAULT_DB_PATH = Path(os.getenv("LOCAL_AI_DB_PATH", "").strip() or (BACKEND_DIR / "local_ai_kb.db"))

STOPWORDS = frozenset(
    "a an and are as at be by can do does for from how i in is it of on or the to what when where which who why with "
    "about than that this these those there their was were will your you my me we our into over under also such very "
    "và của là có cho các một những được trong với khi để này đó thì hay hoặc như về từ cần nên không rất đã đang sẽ "
    "bị tại theo đến các bạn tôi mình giúp hỏi biết nào gì sao thế nào bao nhiêu".split()
)

# Bilingual scientific synonym pairs so Vietnamese queries match English documents and vice versa.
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


def strip_accents(text: str) -> str:
    text = unicodedata.normalize("NFD", text or "")
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return text.replace("đ", "d").replace("Đ", "D")


def tokenize(text: str) -> list[str]:
    plain = strip_accents(text).lower()
    raw_tokens = re.findall(r"[a-z0-9]+(?:[-_.][a-z0-9]+)*", plain)
    tokens = []
    for tok in raw_tokens:
        if len(tok) <= 1 or tok in STOPWORDS:
            continue
        tokens.append(tok)
        # Also split hyphenated/underscored identifiers like km-94 -> km, 94
        if any(sep in tok for sep in ("-", "_", ".")):
            for part in re.split(r"[-_.]", tok):
                if len(part) > 1 and part not in STOPWORDS:
                    tokens.append(part)
    # Add compact bigrams for Vietnamese phrases (e.g., "kham_la", "choi_rong", "tinh_bot")
    bigrams = [f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1)]
    return tokens + bigrams


def expand_synonyms(text: str) -> str:
    plain = strip_accents(text).lower()
    extras = []
    for group in SYNONYM_GROUPS:
        if any(term in plain for term in group):
            extras.extend(group)
    return " ".join(extras)


def load_js_export(js_path: Path, export_name: str):
    """Evaluate a frontend ES module data file using Node.js and return parsed JSON."""
    script = (
        f"import {{ {export_name} }} from {json.dumps(js_path.as_uri())};"
        f"console.log(JSON.stringify({export_name}));"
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
    if len(nums) == 1:
        return (nums[0], nums[0])
    return (min(nums), max(nums))


CURATED_KNOWLEDGE = [
    {
        "id": "genomics_reference_v8",
        "category": "genomics",
        "title_vi": "Hệ gen tham chiếu cây sắn Manihot esculenta v8.1 (GCF_001659605.2)",
        "title_en": "Cassava Reference Genome Manihot esculenta v8.1 (GCF_001659605.2)",
        "keywords": "Manihot esculenta v8 v8.1 GCF_001659605.2 AM560-2 2n=36 18 chromosomes genome reference DOE-JGI NCBI Ensembl Plants 36299 29735",
        "content_vi": (
            "### Hệ gen tham chiếu cây sắn (*Manihot esculenta* Crantz)\n\n"
            "- **Dòng tham chiếu:** `AM560-2` (dòng cận giao một phần, chuẩn quốc tế của DOE-JGI / NCBI RefSeq / Ensembl Plants).\n"
            "- **Phiên bản lắp ráp:** `M.esculenta_v8` (RefSeq Accession: `GCF_001659605.2`), cấp độ nhiễm sắc thể hoàn chỉnh.\n"
            "- **Cấu trúc nhiễm sắc thể:** Loài lưỡng bội **2n = 36** (**18 cặp nhiễm sắc thể**), kích thước hệ gen ước tính khoảng **~750 Mbp**.\n"
            "- **Dữ liệu trên Cassava Hub:** Đã lập chỉ mục **36.299 gen** và **29.735 trình tự mã hóa (CDS)** cho phép tra cứu trực tiếp, chạy **Local BLAST**, **Thiết kế mồi PCR** và xem trên **IGV.js** tại mục **Tra cứu Gen** (`/tra-cuu-gen`)."
        ),
        "content_en": (
            "### Cassava (*Manihot esculenta* Crantz) Reference Genome\n\n"
            "- **Reference line:** `AM560-2` (partially inbred genotype maintained by DOE-JGI / NCBI RefSeq / Ensembl Plants).\n"
            "- **Assembly:** `M.esculenta_v8` (RefSeq Accession: `GCF_001659605.2`), chromosome-level assembly.\n"
            "- **Karyotype:** Diploid **2n = 36** (**18 chromosomes**), estimated genome size **~750 Mbp**.\n"
            "- **Cassava Hub coverage:** **36,299 indexed genes** and **29,735 RefSeq coding sequences (CDS)** available for search, **Local BLAST**, **PCR Primer Design**, and **IGV.js** visualization in **Gene Lookup** (`/tra-cuu-gen`)."
        ),
    },
    {
        "id": "genomics_cmd2_resistance",
        "category": "genomics",
        "title_vi": "Locus kháng bệnh khảm lá sắn CMD2 trên nhiễm sắc thể số 12",
        "title_en": "CMD2 Cassava Mosaic Disease Resistance Locus on Chromosome 12",
        "keywords": "CMD2 MeCMD2 chromosome 12 NST 12 khang kham la SLCMV mosaic resistance marker S12_7926132 TMEB419 HN1 HN3 HN5",
        "content_vi": (
            "### Locus kháng bệnh khảm lá sắn `CMD2`\n\n"
            "- **Vị trí hệ gen:** Định vị trên **Nhiễm sắc thể số 12 (Chromosome 12)** của hệ gen *Manihot esculenta*, liên kết chặt với các chỉ thị phân tử như `S12_7926132`.\n"
            "- **Cơ chế di truyền:** Locus trội tự nhiên giúp cây sắn kháng mạnh các chủng virus gây bệnh khảm lá (CMD / SLCMV) mà không làm giảm năng suất củ.\n"
            "- **Ứng dụng chọn giống tại Việt Nam:** Được chuyển nạp thông qua lai hữu tính và chọn lọc bằng chỉ thị phân tử (MAS) để phát triển các giống sắn kháng CMD như **HN1, HN3, HN5** (nguồn gốc từ dòng TMEB419/TME3 của IITA-CIAT)."
        ),
        "content_en": (
            "### `CMD2` Cassava Mosaic Disease Resistance Locus\n\n"
            "- **Genomic location:** Mapped to **Chromosome 12** of *Manihot esculenta* (closely linked to SNP markers such as `S12_7926132`).\n"
            "- **Genetics:** A major dominant resistance locus conferring strong protection against cassava mosaic begomoviruses (including SLCMV).\n"
            "- **Breeding impact:** Deployed via marker-assisted selection (MAS) in Vietnam and Southeast Asia to breed CMD-resistant cultivars such as **HN1, HN3, and HN5**."
        ),
    },
    {
        "id": "genomics_megbss1_starch",
        "category": "genomics",
        "title_vi": "Gen MeGBSS1 (Granule-Bound Starch Synthase 1) và tổng hợp tinh bột sắn",
        "title_en": "MeGBSS1 (Granule-Bound Starch Synthase 1) and Cassava Starch Biosynthesis",
        "keywords": "MeGBSS1 GBSS1 LOC110609003 110609003 amylose amylopectin waxy starch tinh bot CRISPR/Cas9",
        "content_vi": (
            "### Gen `MeGBSS1` (Granule-Bound Starch Synthase 1)\n\n"
            "- **Mã tham chiếu trên Cassava Hub:** `LOC110609003` (GeneID: `110609003`).\n"
            "- **Chức năng sinh học:** Mã hóa enzyme tổng hợp **amylose** gắn hạt tinh bột — enzyme then chốt quyết định tỷ lệ amylose/amylopectin trong củ sắn.\n"
            "- **Ứng dụng công nghệ sinh học:** Đột biến hoặc chỉnh sửa gen `MeGBSS1` bằng **CRISPR/Cas9** tạo ra giống **sắn nếp (waxy cassava)** gần như không có amylose (~100% amylopectin), có giá trị cao trong công nghiệp thực phẩm và tinh bột biến tính."
        ),
        "content_en": (
            "### `MeGBSS1` (Granule-Bound Starch Synthase 1)\n\n"
            "- **Cassava Hub ID:** `LOC110609003` (GeneID: `110609003`).\n"
            "- **Function:** Encodes the primary enzyme responsible for **amylose** synthesis in cassava storage root starch granules.\n"
            "- **Biotechnology:** Loss-of-function mutations or **CRISPR/Cas9** editing of `MeGBSS1` produce **waxy (amylose-free)** cassava starch with superior freeze-thaw stability for food and industrial applications."
        ),
    },
    {
        "id": "genomics_sweet_transporters",
        "category": "genomics",
        "title_vi": "Họ gen vận chuyển đường MeSWEET ở cây sắn",
        "title_en": "MeSWEET Sugar Transporter Gene Family in Cassava",
        "keywords": "SWEET MeSWEET MeSWEET10a sugar transporter phloem loading storage root sink Xanthomonas CBB",
        "content_vi": (
            "### Họ gen vận chuyển đường `MeSWEET`\n\n"
            "- **Chức năng:** Mã hóa các protein vận chuyển đường (sucrose/hexose) qua màng tế bào, đóng vai trò trung tâm trong nạp đường vào mạch rây (phloem loading), phân phối carbon từ lá xuống củ (sink strength) và tích lũy tinh bột.\n"
            "- **Liên quan đến bệnh hại:** Một số gen như `MeSWEET10a` bị vi khuẩn gây bạc lá sắn (*Xanthomonas phaseoli* pv. *manihotis*) kích hoạt thông qua effector TAL để hút đường nuôi vi khuẩn. Chỉnh sửa vùng promoter của `MeSWEET10a` là hướng nghiên cứu hàng đầu để tạo giống sắn kháng bệnh bạc lá (CBB)."
        ),
        "content_en": (
            "### `MeSWEET` Sugar Transporter Gene Family\n\n"
            "- **Function:** Encodes plasma-membrane sugar transporters essential for phloem loading, carbon partitioning from source leaves to storage roots, and starch accumulation.\n"
            "- **Disease susceptibility:** Bacterial blight (*Xanthomonas phaseoli* pv. *manihotis*) uses TAL effectors to hijack `MeSWEET10a` for sugar efflux. Promoter editing of `MeSWEET10a` is a leading genome-editing strategy for CBB resistance."
        ),
    },
    {
        "id": "genomics_cyanide_safety",
        "category": "safety",
        "title_vi": "Độc tố HCN (Linamarin), gen CYP79D1/CYP79D2 và an toàn thực phẩm khi chế biến sắn",
        "title_en": "Cyanogenic Glucosides (HCN), CYP79D1/CYP79D2 Genes, and Cassava Food Safety",
        "keywords": "HCN cyanide linamarin lotaustralin CYP79D1 CYP79D2 an song ngo doc san che bien luoc phoi kho food safety",
        "content_vi": (
            "### Độc tố Cyanogenic (HCN) và An toàn Thực phẩm\n\n"
            "- **Cơ chế sinh học:** Hai gen song song **`CYP79D1`** và **`CYP79D2`** (họ Cytochrome P450) xúc tác bước mở đầu tổng hợp **linamarin** và **lotaustralin** — khi mô củ bị phá vỡ, enzyme linamarase thủy phân chúng giải phóng khí độc **HCN**.\n"
            "- **Cảnh báo an toàn tuyệt đối:** **Không bao giờ ăn sắn sống hoặc chưa chế biến kỹ**, đặc biệt là các giống sắn công nghiệp/sắn đắng (như KM94, Rayong 9). Cần gọt sạch vỏ (nơi tập trung nhiều HCN nhất), ngâm nước sạch, luộc kỹ mở vung hoặc phơi/lên men đúng quy trình trước khi sử dụng.\n"
            "- **Hướng nghiên cứu:** Chỉnh sửa đồng thời `CYP79D1` và `CYP79D2` bằng CRISPR/Cas9 giúp giảm mạnh hàm lượng HCN trong lá và củ, nâng cao an toàn thực phẩm."
        ),
        "content_en": (
            "### Cyanogenic Glucosides (HCN) & Food Safety\n\n"
            "- **Genetics:** Paralogous cytochrome P450 genes **`CYP79D1`** and **`CYP79D2`** catalyze the first committed step in synthesizing **linamarin** and **lotaustralin**, which release toxic hydrogen cyanide (**HCN**) upon tissue damage.\n"
            "- **Food safety rule:** **Never eat raw or improperly processed cassava**, especially bitter/industrial varieties. Always peel thoroughly (peels hold the highest cyanogen levels), soak, and boil uncovered or ferment/dry properly before consumption.\n"
            "- **Genome editing:** Knocking out `CYP79D1` and `CYP79D2` via CRISPR/Cas9 markedly reduces cyanogen levels in cassava tissues."
        ),
    },
    {
        "id": "agronomy_ipm_pesticide_safety",
        "category": "agronomy",
        "title_vi": "Quản lý dịch hại tổng hợp (IPM), hệ thống hom giống sạch và an toàn thuốc BVTV tại Việt Nam",
        "title_en": "Integrated Pest Management (IPM), Clean Seed Systems, and Pesticide Safety in Vietnam",
        "keywords": "IPM hom giong sach clean seed tissue culture nuoi cay mo thuoc BVTV pesticide Benomyl carbendazim paraquat 2,4-D quy trinh trong san",
        "content_vi": (
            "### Quản lý Dịch hại Tổng hợp (IPM) & Quy tắc An toàn BVTV\n\n"
            "1. **Hom giống sạch bệnh (ưu tiên số 1):** Trên 80% dịch bệnh nghiêm trọng ở sắn (CMD, Chổi rồng *Ceratobasidium theobromae*, Bạc lá CBB) lây lan qua hom giống. Chỉ chọn hom từ ruộng sạch bệnh, ưu tiên nhân giống bằng **nuôi cấy mô** hoặc nhà lưới.\n"
            "2. **Giống kháng bệnh:** Vùng có dịch khảm lá (SLCMV) nên chuyển sang các giống kháng/chống chịu như **HN1, HN3, HN5, KM505**.\n"
            "3. **Vệ sinh đồng ruộng & luân canh:** Nhổ bỏ, tiêu hủy cây bệnh sớm (roguing); luân canh với ngô, lạc, đậu hoặc lúa để cắt cầu nối sâu bệnh và cải tạo đất.\n"
            "4. **Lưu ý pháp lý về thuốc BVTV tại Việt Nam:** **Tuyệt đối không sử dụng các hoạt chất bị cấm tại Việt Nam** như *Benomyl, Carbendazim, Paraquat, 2,4-D*. Trước khi phun bất kỳ thuốc BVTV nào, cần kiểm tra thuốc có nằm trong **Danh mục thuốc BVTV được phép sử dụng trên cây sắn** của Cục Bảo vệ Thực vật."
        ),
        "content_en": (
            "### Integrated Pest Management (IPM) & Vietnam Pesticide Safety\n\n"
            "1. **Clean planting material:** Major cassava diseases (CMD/SLCMV, Witches' Broom caused by *Ceratobasidium theobromae*, CBB) spread primarily via infected stem cuttings. Source stakes from certified disease-free fields or tissue culture.\n"
            "2. **Resistant cultivars:** In CMD-endemic regions, adopt resistant/tolerant varieties such as **HN1, HN3, HN5, and KM505**.\n"
            "3. **Sanitation & rotation:** Rogue infected plants early and rotate cassava with maize, legumes, or rice to break pest/pathogen cycles.\n"
            "4. **Pesticide compliance:** **Never use pesticides banned in Vietnam** (such as *Benomyl, Carbendazim, Paraquat, or 2,4-D*). Always verify that any product is officially registered for cassava before application."
        ),
    },
    {
        "id": "tools_cassava_hub_guide",
        "category": "tools",
        "title_vi": "Hướng dẫn sử dụng các công cụ sinh tin học trên Cassava Hub",
        "title_en": "Guide to Bioinformatics Tools on Cassava Hub",
        "keywords": "BLAST primer PCR IGV.js batch lookup workspace FASTA tra cuu gen cong cu huong dan",
        "content_vi": (
            "### Các công cụ sinh tin học tích hợp trên Cassava Hub\n\n"
            "- **Tra cứu Gen (`/tra-cuu-gen`):** Tìm kiếm 36.299 gen sắn theo tên (`MeGBSS1`, `SWEET`), mô tả (`starch synthase`), mã Locus (`LOC110609003`), hoặc lọc theo 18 nhiễm sắc thể.\n"
            "- **Local BLAST (`/blast`):** So sánh trình tự DNA/CDS trực tiếp với 29.735 trình tự mã hóa RefSeq của sắn ngay trên máy chủ, không cần chờ NCBI.\n"
            "- **Thiết kế mồi PCR (`/thiet-ke-moi`):** Tự động tính Tm, %GC, kiểm tra dimer/hairpin và kiểm tra độ đặc hiệu mồi trên toàn bộ hệ gen sắn.\n"
            "- **Trình duyệt hệ gen IGV.js & Workspace:** Xem trực quan vị trí gen, tải nhanh hàng loạt trình tự FASTA và trích dẫn chuẩn **APA / BibTeX / RIS**."
        ),
        "content_en": (
            "### Bioinformatics Tools on Cassava Hub\n\n"
            "- **Gene Lookup (`/tra-cuu-gen`):** Search 36,299 cassava genes by symbol (`MeGBSS1`, `SWEET`), description (`starch synthase`), Locus ID (`LOC110609003`), or browse all 18 chromosomes.\n"
            "- **Local BLAST (`/blast`):** Fast local sequence alignment against 29,735 RefSeq cassava coding sequences.\n"
            "- **PCR Primer Design (`/thiet-ke-moi`):** Calculates Tm, GC%, secondary structures, and checks genome-wide amplicon specificity.\n"
            "- **IGV.js, Workspace & Citations:** Visualize loci, bulk-export FASTA files, and export **APA / BibTeX / RIS** citations."
        ),
    },
]


def build_corpus() -> dict:
    vi_varieties = load_js_export(FRONTEND_DATA / "cassavaVarieties.js", "cassavaVarieties")
    en_varieties = load_js_export(FRONTEND_DATA / "cassavaVarieties_en.js", "cassavaVarieties")
    vi_diseases = load_js_export(FRONTEND_DATA / "cassavaDiseases.js", "cassavaDiseases")
    en_diseases = load_js_export(FRONTEND_DATA / "cassavaDiseases_en.js", "cassavaDiseases")
    genomics_groups = load_js_export(FRONTEND_DATA / "genomicsReferences.js", "GENOMICS_REFERENCES")
    docs_json = json.loads((FRONTEND_DATA / "documents.json").read_text(encoding="utf-8"))

    en_var_map = {v["id"]: v for v in en_varieties}
    en_dis_map = {d["id"]: d for d in en_diseases}

    varieties = []
    for v in vi_varieties:
        ev = en_var_map.get(v["id"], v)
        y_min, y_max = parse_number_range(v.get("yield", ""))
        s_min, s_max = parse_number_range(v.get("starch", ""))
        varieties.append({
            "id": v["id"],
            "name": v["name"],
            "name_en": ev.get("name", v["name"]),
            "origin_vi": v.get("origin", ""),
            "origin_en": ev.get("origin", ""),
            "creator_vi": v.get("creator", ""),
            "creator_en": ev.get("creator", ""),
            "year": str(v.get("year", "")),
            "yield_str": str(v.get("yield", "")),
            "yield_min": y_min,
            "yield_max": y_max,
            "starch_str": str(v.get("starch", "")),
            "starch_min": s_min,
            "starch_max": s_max,
            "characteristics_vi": v.get("characteristics", ""),
            "characteristics_en": ev.get("characteristics", ""),
        })

    diseases = []
    for d in vi_diseases:
        ed = en_dis_map.get(d["id"], d)
        diseases.append({
            "id": d["id"],
            "name_vi": d["name"],
            "name_en": ed.get("name", d["name"]),
            "scientific_name": d.get("scientificName", ""),
            "category_vi": d.get("category", ""),
            "category_en": ed.get("category", ""),
            "pathogen_vi": d.get("pathogen", ""),
            "pathogen_en": ed.get("pathogen", ""),
            "symptoms_vi": d.get("symptoms", ""),
            "symptoms_en": ed.get("symptoms", ""),
            "epidemiology_vi": d.get("epidemiology", ""),
            "epidemiology_en": ed.get("epidemiology", ""),
            "management_vi": d.get("management", ""),
            "management_en": ed.get("management", ""),
        })

    genomics_refs = []
    for group in genomics_groups:
        gid = group.get("id", "reference")
        for idx, item in enumerate(group.get("items", []), 1):
            genomics_refs.append({
                "id": f"gref_{gid}_{idx}",
                "group": gid,
                "title": item.get("title", ""),
                "source": item.get("source", ""),
                "url": item.get("url", ""),
                "note_vi": item.get("note", {}).get("vi", ""),
                "note_en": item.get("note", {}).get("en", ""),
            })

    def _as_text(val, lang="vi") -> str:
        if isinstance(val, dict):
            return str(val.get(lang) or val.get("en") or val.get("vi") or "")
        return str(val or "")

    publications = []
    for pub in docs_json.get("publications", []):
        parts_summary = []
        for part in (pub.get("parts") or [])[:25]:
            ptitle = _as_text(part.get("title"), "vi")
            pauth = _as_text(part.get("authors"), "vi")
            if ptitle:
                parts_summary.append(f"{ptitle} ({pauth})" if pauth else ptitle)
        publications.append({
            "id": str(pub.get("id", "")),
            "type": str(pub.get("type", "")),
            "year": pub.get("year"),
            "title_vi": _as_text(pub.get("title_vi") or pub.get("title"), "vi"),
            "title_en": _as_text(pub.get("title_en") or pub.get("title"), "en"),
            "authors": _as_text(pub.get("authors"), "vi"),
            "topics": [str(t) for t in (pub.get("topics") or [])],
            "countries": [str(c) for c in (pub.get("countries") or [])],
            "parts_preview": "; ".join(parts_summary[:12]),
            "parts_count": len(pub.get("parts") or []),
        })

    return {
        "version": 1,
        "varieties": varieties,
        "diseases": diseases,
        "genomics_references": genomics_refs,
        "publications": publications,
        "curated": CURATED_KNOWLEDGE,
    }


def _corpus_to_documents(corpus: dict) -> list[dict]:
    """Flatten every knowledge entity into indexable documents for BM25 + TF-IDF."""
    docs = []

    for v in corpus.get("varieties", []):
        search_text = " ".join([
            v["name"], v["name_en"], v["origin_vi"], v["origin_en"],
            v["creator_vi"], v["year"], f"nang suat {v['yield_str']} tan/ha",
            f"tinh bot {v['starch_str']}%", v["characteristics_vi"], v["characteristics_en"],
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
        search_text = " ".join([
            c["title_vi"], c["title_en"], c.get("keywords", ""),
            c["content_vi"], c["content_en"],
        ])
        docs.append({
            "doc_id": f"curated:{c['id']}",
            "kind": "curated",
            "entity_id": c["id"],
            "title_vi": c["title_vi"],
            "title_en": c["title_en"],
            "search_text": f"{search_text} {expand_synonyms(search_text)}",
            "payload": c,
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

    for p in corpus.get("publications", []):
        search_text = " ".join([
            p["title_vi"], p["title_en"], p["authors"], str(p.get("year") or ""),
            " ".join(p.get("topics") or []), " ".join(p.get("countries") or []),
            p.get("parts_preview", ""),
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

    return docs


def train_database(corpus: dict, db_path: Path) -> dict:
    """Train the TF-IDF vocabulary/vectors and populate SQLite FTS5 BM25 index."""
    docs = _corpus_to_documents(corpus)
    doc_tokens = [tokenize(d["search_text"]) for d in docs]
    n_docs = len(docs)

    # Compute document frequencies and smooth IDF weights: log((N + 1) / (df + 1)) + 1
    df: Counter[str] = Counter()
    for toks in doc_tokens:
        for t in set(toks):
            df[t] += 1

    idf = {term: math.log((n_docs + 1.0) / (freq + 1.0)) + 1.0 for term, freq in df.items()}

    # Compute L2-normalized sublinear TF-IDF sparse vector per document
    doc_vectors = []
    for toks in doc_tokens:
        tf = Counter(toks)
        weights = {}
        norm_sq = 0.0
        for term, count in tf.items():
            w = (1.0 + math.log(count)) * idf[term]
            weights[term] = w
            norm_sq += w * w
        norm = math.sqrt(norm_sq) or 1.0
        # Keep top 120 highest-weight terms per document for fast, compact cosine similarity
        top_terms = sorted(weights.items(), key=lambda kv: kv[1], reverse=True)[:120]
        doc_vectors.append({term: round(val / norm, 5) for term, val in top_terms})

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
                payload_json TEXT NOT NULL,
                tfidf_json TEXT NOT NULL
            );
            CREATE TABLE tfidf_idf (
                term TEXT PRIMARY KEY,
                idf REAL NOT NULL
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
            "INSERT INTO tfidf_idf (term, idf) VALUES (?, ?)",
            [(term, round(val, 6)) for term, val in idf.items()],
        )
        conn.executemany(
            "INSERT INTO kb_docs (doc_id, kind, entity_id, title_vi, title_en, payload_json, tfidf_json) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            [
                (
                    d["doc_id"],
                    d["kind"],
                    d["entity_id"],
                    d["title_vi"],
                    d["title_en"],
                    json.dumps(d["payload"], ensure_ascii=False),
                    json.dumps(vec, ensure_ascii=False),
                )
                for d, vec in zip(docs, doc_vectors)
            ],
        )
        conn.executemany(
            "INSERT INTO kb_fts (doc_id, kind, title, body) VALUES (?, ?, ?, ?)",
            [
                (
                    d["doc_id"],
                    d["kind"],
                    f"{d['title_vi']} {d['title_en']}",
                    d["search_text"],
                )
                for d in docs
            ],
        )

        stats = {
            "total_documents": n_docs,
            "varieties": len(corpus.get("varieties", [])),
            "diseases": len(corpus.get("diseases", [])),
            "genomics_references": len(corpus.get("genomics_references", [])),
            "publications": len(corpus.get("publications", [])),
            "curated_topics": len(corpus.get("curated", [])),
            "vocabulary_size": len(idf),
        }
        conn.executemany(
            "INSERT INTO meta (key, value) VALUES (?, ?)",
            [(k, str(v)) for k, v in stats.items()],
        )

    if db_path.exists():
        db_path.unlink()
    tmp_path.replace(db_path)
    return stats


def main() -> None:
    print("Extracting website datasets (varieties, diseases, genomics, documents)...")
    corpus = build_corpus()
    CORPUS_PATH.parent.mkdir(parents=True, exist_ok=True)
    CORPUS_PATH.write_text(json.dumps(corpus, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved portable corpus to {CORPUS_PATH}")

    print(f"Training local BM25 + TF-IDF AI index at {DEFAULT_DB_PATH}...")
    stats = train_database(corpus, DEFAULT_DB_PATH)
    print("Training complete:", json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
