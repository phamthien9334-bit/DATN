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
        "title_vi": "Locus kháng bệnh khảm lá sắn CMD2 (gen MePOLD1) trên nhiễm sắc thể số 12",
        "title_en": "CMD2 Cassava Mosaic Disease Resistance Locus (MePOLD1) on Chromosome 12",
        "keywords": "CMD2 MeCMD2 MePOLD1 110628780 chromosome 12 NST 12 khang kham la SLCMV mosaic resistance marker S12_7926132 TMEB419 HN1 HN3 HN5 Lim 2022",
        "content_vi": (
            "### Locus kháng bệnh khảm lá sắn `CMD2` (Gen ứng viên `MePOLD1`)\n\n"
            "- **Vị trí hệ gen & GeneID:** Định vị trên **Nhiễm sắc thể số 12 (Chromosome 12)**, liên kết chặt với chỉ thị `S12_7926132`. Nghiên cứu của *Lim và cs. (2022, Nature Communications)* xác định gen ứng viên là **`MePOLD1`** (GeneID: `110628780` — DNA polymerase delta subunit 1).\n"
            "- **Cơ chế di truyền:** Locus trội tự nhiên giúp cây sắn kháng mạnh các chủng virus gây bệnh khảm lá (CMD / SLCMV) mà không làm giảm năng suất củ.\n"
            "- **Ứng dụng chọn giống tại Việt Nam:** Được chuyển nạp qua lai hữu tính và chọn lọc bằng chỉ thị phân tử (MAS) để tạo các giống sắn kháng CMD chủ lực như **HN1, HN3, HN5** (nguồn gốc dòng TMEB419/TME3)."
        ),
        "content_en": (
            "### `CMD2` Cassava Mosaic Disease Resistance Locus (`MePOLD1`)\n\n"
            "- **Genomic location & GeneID:** Mapped to **Chromosome 12** (linked to marker `S12_7926132`). *Lim et al. (2022, Nature Communications)* identified **`MePOLD1`** (GeneID: `110628780`, DNA polymerase delta subunit 1) as the causal resistance gene.\n"
            "- **Genetics:** Dominant resistance locus conferring strong field resistance against cassava mosaic begomoviruses (including SLCMV).\n"
            "- **Breeding impact:** Deployed via marker-assisted selection (MAS) in Vietnam and Southeast Asia in cultivars such as **HN1, HN3, and HN5**."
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
    {
        "id": "agronomy_planting_technique",
        "category": "agronomy",
        "title_vi": "Kỹ thuật trồng sắn, thời vụ, chọn hom giống và mật độ chuẩn",
        "title_en": "Cassava Cultivation, Planting Seasons, Stake Selection, and Spacing",
        "keywords": "ky thuat trong san thoi vu mat do khoang cach chon hom giong cham soc dat trong lam dat vun goc",
        "content_vi": (
            "### Kỹ thuật Trồng & Chăm sóc Sắn Chuẩn Khoa học\n\n"
            "1. **Thời vụ trồng theo vùng sinh thái Việt Nam:**\n"
            "   - *Miền Bắc & Bắc Trung Bộ:* Trồng vụ Xuân (tháng 1–3 dương lịch), thu hoạch tháng 10–12.\n"
            "   - *Tây Nguyên & Duyên hải Nam Trung Bộ:* Trồng đầu mùa mưa (tháng 4–5).\n"
            "   - *Đông Nam Bộ (Tây Ninh, Đồng Nai, Bình Phước):* Vụ chính đầu mùa mưa (tháng 4–6) và vụ Đông Xuân trên đất chủ động nước (tháng 10–11).\n"
            "2. **Tiêu chuẩn chọn & cắt hom giống:** Chọn thân bánh tẻ (8–12 tháng tuổi) từ ruộng **sạch bệnh hoàn toàn**, đường kính hom 2–3 cm, chặt dài **15–20 cm** có **5–7 mắt mầm** khỏe, vết cắt phẳng không dập vỏ.\n"
            "3. **Mật độ & khoảng cách trồng:** Phổ biến **0,8 m × 1,0 m** (~12.500 cây/ha) với giống ít phân cành (KM419, KM94) hoặc **1,0 m × 1,0 m** (~10.000 cây/ha) với đất tốt/giống tán rộng.\n"
            "4. **Làm cỏ & chăm sóc:** Làm cỏ sạch trong **60 ngày đầu** (giai đoạn quyết định hình thành củ); kết hợp vun gốc nhẹ giúp thoát nước và hạn chế đổ ngã."
        ),
        "content_en": (
            "### Scientific Cassava Cultivation & Planting Guide\n\n"
            "1. **Planting seasons in Vietnam:** North/North-Central (Jan–Mar), Central Highlands (Apr–May, start of rainy season), Southeast Vietnam (Apr–Jun main crop; Oct–Nov irrigated winter-spring crop).\n"
            "2. **Stake selection:** Harvest mature stems (8–12 months old) from **disease-free fields**, 2–3 cm diameter, cut **15–20 cm** long with **5–7 healthy nodes**.\n"
            "3. **Spacing & density:** **0.8 m × 1.0 m** (~12,500 plants/ha) for erect/non-branching cultivars (KM419, KM94) or **1.0 m × 1.0 m** (~10,000 plants/ha) on fertile soils.\n"
            "4. **Weed control:** Keep fields weed-free during the critical **first 60 days** after planting when storage root initiation occurs."
        ),
    },
    {
        "id": "agronomy_fertilizer_soil",
        "category": "agronomy",
        "title_vi": "Quy trình bón phân cân đối N-P-K và chống xói mòn đất trồng sắn",
        "title_en": "Balanced N-P-K Fertilization and Soil Conservation for Cassava",
        "keywords": "bon phan phan bon NPK dam lan kali phan huu co xoi mon dat doc trong xen dau lac ngo cai tao dat",
        "content_vi": (
            "### Quy trình Bón phân Cân đối & Bảo vệ Đất Trồng Sắn\n\n"
            "- **Nhu cầu dinh dưỡng đặc thù:** Cây sắn hút rất nhiều **Kali (K)** để tổng hợp và vận chuyển tinh bột về củ (tỷ lệ khuyến nghị thường giàu K, cân đối N-P-K khoảng `80–100 kg N : 40–60 kg P₂O₅ : 80–120 kg K₂O / ha` tùy độ phì đất, kết hợp **5–10 tấn phân hữu cơ/chuồng hoai mục**).\n"
            "- **Chia đợt bón hiệu quả:**\n"
            "  1. *Bón lót:* 100% phân hữu cơ + 100% Lân (P) + 20–30% Đạm (N) + 20–30% Kali (K).\n"
            "  2. *Bón thúc đợt 1 (30–45 ngày sau trồng):* 40% N + 30–40% K kết hợp làm cỏ lần 1.\n"
            "  3. *Bón thúc đợt 2 (60–90 ngày sau trồng):* Phần N và K còn lại để nuôi củ, tăng hàm lượng tinh bột.\n"
            "- **Chống thoái hóa & xói mòn đất dốc:** Trồng sắn theo đường đồng mức, trồng băng cỏ chắn xói mòn (cỏ vetiver/paspalum) và **trồng xen đậu phộng, đậu xanh hoặc đậu đen** giúp cố định đạm sinh học và giữ ẩm mặt đất."
        ),
        "content_en": (
            "### Balanced Fertilization & Soil Conservation in Cassava\n\n"
            "- **Nutrient balance:** Cassava has a high demand for **Potassium (K)** to drive starch synthesis and root bulking. Typical balanced rates are `80–100 kg N : 40–60 kg P₂O₅ : 80–120 kg K₂O / ha` plus **5–10 t/ha composted organic manure**.\n"
            "- **Split application:** Basal (100% organic + 100% P + 20–30% N/K), 1st top-dressing at 30–45 DAP (40% N + 30–40% K), 2nd top-dressing at 60–90 DAP (remaining N & K).\n"
            "- **Erosion control on slopes:** Plant along contours, establish grass contour hedgerows, and intercrop with legumes (groundnut, mungbean) to fix nitrogen and protect topsoil."
        ),
    },
    {
        "id": "postharvest_ppd_storage",
        "category": "postharvest",
        "title_vi": "Hiện tượng chỉ xanh / Thối sinh lý sau thu hoạch (PPD) và cách bảo quản củ & hom sắn",
        "title_en": "Post-harvest Physiological Deterioration (PPD) and Cassava Root/Stake Storage",
        "keywords": "PPD chi xanh thoi sinh ly sau thu hoach bao quan cu bao quan hom giong scopoletin ROS oxy hoa thu hoach che bien",
        "content_vi": (
            "### Hiện tượng Chỉ xanh / Thối sinh lý sau thu hoạch (PPD)\n\n"
            "- **Bản chất khoa học:** Củ sắn tươi hư hỏng rất nhanh trong vòng **24–72 giờ** sau khi thu hoạch do **PPD (*Post-harvest Physiological Deterioration*)** — hiện tượng stress oxy hóa nội sinh (tích tụ gốc tự do **ROS** và hợp chất phenolic **scopoletin** làm các bó mạch củ chuyển màu xanh đen/nâu), sau đó mới bị nấm/vi khuẩn thứ cấp xâm nhập gây thối.\n"
            "- **Biện pháp giảm thiểu PPD:**\n"
            "  - Thu hoạch đúng độ chín (9–11 tháng), tránh làm trầy xước cơ học củ.\n"
            "  - Vận chuyển và chế biến (băm lát phơi khô, nghiền tinh bột) ngay trong vòng **24–48 giờ** sau nhổ.\n"
            "  - Bảo quản củ tươi ngắn ngày bằng tráng sáp (waxing), bảo quản lạnh/độ ẩm cao hoặc chọn giống có hàm lượng beta-carotene/chất chống oxy hóa cao.\n"
            "- **Bảo quản hom giống qua mùa khô/đông:** Bó đứng thân sắn còn nguyên dài nơi râm mát, thoáng gió, tránh ẩm ướt gây nấm mốc và chỉ chặt hom ngay trước khi trồng."
        ),
        "content_en": (
            "### Post-harvest Physiological Deterioration (PPD) & Storage\n\n"
            "- **Biology:** Fresh cassava roots deteriorate within **24–72 hours** after harvest due to **PPD** — an oxidative stress cascade involving **ROS** and **scopoletin** accumulation causing blue-black vascular streaking, followed by microbial decay.\n"
            "- **Mitigation:** Minimize mechanical wounding at harvest, process roots (chipping/drying or starch extraction) within **24–48 hours**, or apply waxing/cold-storage for fresh markets.\n"
            "- **Stake storage:** Store full-length stems upright in cool, shaded, well-ventilated areas and cut stakes immediately before planting."
        ),
    },
    {
        "id": "biotech_breeding_tissue_culture",
        "category": "genomics",
        "title_vi": "Công nghệ sinh học sắn: Nuôi cấy mô sạch bệnh, MAS, Genomic Selection và CRISPR/Cas9",
        "title_en": "Cassava Biotechnology: Meristem Culture, MAS, Genomic Selection, and CRISPR/Cas9",
        "keywords": "nuoi cay mo meristem tissue culture chon giong MAS Genomic Selection CRISPR Cas9 chinh sua gen cong nghe sinh hoc nhan giong sach benh",
        "content_vi": (
            "### Công nghệ Sinh học & Chọn giống Sắn Hiện đại\n\n"
            "1. **Nuôi cấy mô đỉnh sinh trưởng (*Meristem culture*):** Kết hợp xử lý nhiệt (*thermotherapy*) giúp loại bỏ hoàn toàn virus khảm lá (SLCMV) và nấm chổi rồng (*Ceratobasidium theobromae*), tạo nguồn cây mẹ siêu nguyên chủng sạch bệnh.\n"
            "2. **Chọn lọc bằng chỉ thị phân tử (MAS):** Sử dụng chỉ thị SNP liên kết locus **`CMD2` (`MePOLD1`)** trên NST 12 giúp sàng lọc sớm cây con kháng bệnh khảm lá ngay ở giai đoạn vườn ươm.\n"
            "3. **Chọn lọc hệ gen (*Genomic Selection*):** Dự đoán giá trị giống (GEBV) cho các tính trạng đa gen như năng suất củ, hàm lượng tinh bột và chất khô, rút ngắn chu kỳ chọn giống từ 8–10 năm xuống còn 3–5 năm.\n"
            "4. **Chỉnh sửa gen CRISPR/Cas9:** Đã thành công trên các gen mục tiêu như **`MeGBSS1`** (tạo sắn nếp không amylose), **`CYP79D1/CYP79D2`** (giảm mạnh độc tố HCN) và vùng promoter **`MeSWEET10a`** (tăng kháng bệnh bạc lá CBB)."
        ),
        "content_en": (
            "### Modern Cassava Biotechnology & Breeding\n\n"
            "1. **Meristem culture & thermotherapy:** Eliminates SLCMV and vascular pathogens (*Ceratobasidium theobromae*) to establish certified clean foundation seed.\n"
            "2. **Marker-Assisted Selection (MAS):** Uses chromosome-12 SNP markers linked to **`CMD2` (`MePOLD1`)** to screen CMD resistance at the seedling stage.\n"
            "3. **Genomic Selection (GS):** Predicts genomic breeding values for complex traits (yield, dry matter, starch), shortening breeding cycles.\n"
            "4. **CRISPR/Cas9 genome editing:** Demonstrated on **`MeGBSS1`** (amylose-free waxy starch), **`CYP79D1/CYP79D2`** (low-cyanide cassava), and **`MeSWEET10a`** promoter (CBB resistance)."
        ),
    },
    {
        "id": "vietnam_regions_varieties",
        "category": "agronomy",
        "title_vi": "Chọn giống sắn phù hợp theo từng vùng sinh thái trọng điểm tại Việt Nam",
        "title_en": "Regional Cassava Variety Recommendations Across Vietnam",
        "keywords": "vung trong tay ninh dong nai binh phuoc gia lai dak lak tay nguyen son la yen bai mien bac dong nam bo chon giong phu hop",
        "content_vi": (
            "### Gợi ý Chọn giống Sắn theo Vùng Sinh thái Việt Nam\n\n"
            "- **Đông Nam Bộ (Tây Ninh, Đồng Nai, Bình Phước — vùng áp lực dịch CMD cao):** Ưu tiên tuyệt đối các giống kháng/chống chịu bệnh khảm lá như **HN1, HN3, HN5, KM505**; hạn chế trồng mới giống mẫn cảm như KM94, KM419 bằng hom không rõ nguồn gốc.\n"
            "- **Tây Nguyên (Gia Lai, Đắk Lắk, Kon Tum — diện tích lớn, đất đỏ bazan):** Phù hợp các giống năng suất và tinh bột cao như **KM140, KM419, KM98-5, HN5** (kết hợp hom sạch bệnh và bón phân cân đối K).\n"
            "- **Trung du & Miền núi phía Bắc (Sơn La, Yên Bái, Phú Thọ — đất dốc, có mùa đông lạnh):** Chọn giống chịu hạn, chịu đất nghèo dinh dưỡng, thu hoạch linh hoạt như **KM94, KM98-7, Sa21-12, BK** kết hợp trồng xen đậu lạc chống xói mòn.\n"
            "- **Duyên hải Nam Trung Bộ & Bắc Trung Bộ:** Ưu tiên giống ngắn ngày, chịu hạn tốt như **KM140, KM98-1, HN3**."
        ),
        "content_en": (
            "### Regional Cassava Variety Recommendations in Vietnam\n\n"
            "- **Southeast Vietnam (Tay Ninh, Dong Nai, Binh Phuoc — high CMD pressure):** Prioritize CMD-resistant varieties (**HN1, HN3, HN5, KM505**) with certified clean stakes.\n"
            "- **Central Highlands (Gia Lai, Dak Lak, Kon Tum — basalt soils):** High-yield, high-starch lines (**KM140, KM419, KM98-5, HN5**) with balanced potassium fertilization.\n"
            "- **Northern Midlands & Mountains (Son La, Yen Bai, Phu Tho — sloped soils):** Drought-tolerant, adaptable varieties (**KM94, KM98-7, BK**) intercropped with legumes.\n"
            "- **Central Coast:** Early-bulking, drought-tolerant cultivars (**KM140, KM98-1, HN3**)."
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
    chapters = []
    for pub in docs_json.get("publications", []):
        pub_id = str(pub.get("id", ""))
        pub_year = pub.get("year")
        pub_title_vi = _as_text(pub.get("title_vi") or pub.get("title"), "vi")
        pub_title_en = _as_text(pub.get("title_en") or pub.get("title"), "en")
        pub_topics = [str(t) for t in (pub.get("topics") or [])]
        pub_countries = [str(c) for c in (pub.get("countries") or [])]

        parts_summary = []
        for idx, part in enumerate(pub.get("parts") or [], 1):
            ptitle = _as_text(part.get("title"), "vi")
            pauth = _as_text(part.get("authors"), "vi")
            psec = _as_text(part.get("section"), "vi")
            if ptitle:
                parts_summary.append(f"{ptitle} ({pauth})" if pauth else ptitle)
                chapters.append({
                    "id": str(part.get("id") or f"{pub_id}_p{idx}"),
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
            "type": str(pub.get("type", "")),
            "year": pub_year,
            "title_vi": pub_title_vi,
            "title_en": pub_title_en,
            "authors": _as_text(pub.get("authors"), "vi"),
            "topics": pub_topics,
            "countries": pub_countries,
            "parts_preview": "; ".join(parts_summary[:12]),
            "parts_count": len(pub.get("parts") or []),
        })

    # Mine real functional gene family & chromosome summaries from gene_cache.db
    gene_families = _mine_gene_families()

    return {
        "version": 2,
        "varieties": varieties,
        "diseases": diseases,
        "genomics_references": genomics_refs,
        "publications": publications,
        "chapters": chapters,
        "gene_families": gene_families,
        "curated": CURATED_KNOWLEDGE,
    }


def _mine_gene_families() -> list[dict]:
    """Mine real gene counts and sample loci from backend/gene_cache.db (36,299 genes)."""
    gene_db = Path(os.getenv("GENE_DB_PATH", "").strip() or (BACKEND_DIR / "gene_cache.db"))
    if not gene_db.exists():
        return []

    family_specs = [
        (
            "fam_starch",
            "Họ gen tổng hợp & chuyển hóa tinh bột (Starch & Sucrose)",
            "Starch & Sucrose Biosynthesis Gene Family",
            "starch synthase|amylose|glucan|sucrose synthase|ADP-glucose|isoamylase|pullulanase",
            "tinh bot starch synthase amylose sucrose glucan gbss sbe agpase",
        ),
        (
            "fam_disease_resistance",
            "Họ gen kháng bệnh thực vật (Disease Resistance / NBS-LRR / PR)",
            "Plant Disease Resistance (NBS-LRR / R-genes / PR) Family",
            "disease resistance|TMV resistance|pathogenesis-related|LRR receptor|WRKY",
            "khang benh disease resistance nbs lrr r-gene wrky pathogenesis immunity",
        ),
        (
            "fam_drought_stress",
            "Họ gen chống chịu hạn & stress phi sinh học (Drought / Heat / Salt)",
            "Drought, Heat & Abiotic Stress Response Genes",
            "dehydration|drought|heat shock|late embryogenesis|DREB|abscisic acid|aquaporin",
            "chiu han drought heat shock stress phi sinh hoc aba dreb aquaporin lea",
        ),
        (
            "fam_sugar_transporter",
            "Họ gen vận chuyển đường (SWEET / Sugar Transporters)",
            "Sugar Transporter (SWEET / SUT / STP) Gene Family",
            "bidirectional sugar transporter|SWEET|sucrose transport|sugar transport",
            "van chuyen duong sugar transporter sweet sucrose phloem sink",
        ),
        (
            "fam_cyanogenesis",
            "Họ gen tổng hợp & phân giải Cyanogenic (HCN / Cytochrome P450)",
            "Cyanogenic Glucoside & Cytochrome P450 Gene Family",
            "cytochrome P450|linamarase|beta-glucosidase|hydroxynitrile",
            "doc to hcn cyanide linamarin cytochrome p450 cyp79d1 cyp79d2 glucosidase",
        ),
        (
            "fam_photosynthesis",
            "Họ gen quang hợp & cố định carbon (Photosynthesis / RuBisCO)",
            "Photosynthesis & Carbon Fixation Gene Family",
            "photosystem|chlorophyll a-b binding|ribulose bisphosphate|RuBisCO",
            "quang hop photosynthesis chlorophyll rubisco rbcs lhcb carbon fixation",
        ),
        (
            "fam_transcription_factors",
            "Họ nhân tố phiên mã điều hòa sinh trưởng (MYB / NAC / bHLH / AP2)",
            "Major Transcription Factors (MYB / NAC / bHLH / AP2-ERF)",
            "transcription factor MYB|NAC domain|transcription factor bHLH|ethylene-responsive transcription",
            "nhan to phien ma transcription factor myb nac bhlh erf ap2 dieu hoa gen",
        ),
    ]

    results = []
    with closing(sqlite3.connect(str(gene_db))) as conn:
        for fid, title_vi, title_en, pattern, kw in family_specs:
            terms = [t.strip() for t in pattern.split("|") if t.strip()]
            where = " OR ".join("LOWER(description) LIKE ?" for _ in terms)
            params = [f"%{t.lower()}%" for t in terms]
            total = conn.execute(
                f"SELECT COUNT(*) FROM gene_summary_cache WHERE {where}", params
            ).fetchone()[0]
            samples = conn.execute(
                f"SELECT uid, name, chromosome, description FROM gene_summary_cache "
                f"WHERE {where} LIMIT 6",
                params,
            ).fetchall()
            if total > 0:
                results.append({
                    "id": fid,
                    "title_vi": title_vi,
                    "title_en": title_en,
                    "keywords": kw,
                    "count": total,
                    "samples": [
                        {"uid": s[0], "name": s[1], "chromosome": s[2], "description": s[3]}
                        for s in samples
                    ],
                })
    return results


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

    for fam in corpus.get("gene_families", []):
        sample_txt = " ".join(
            f"{s['name']} {s['uid']} {s['description']}" for s in fam.get("samples", [])
        )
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
            "chapters": len(corpus.get("chapters", [])),
            "gene_families": len(corpus.get("gene_families", [])),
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
