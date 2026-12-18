# 🌿 Cassava Hub — Trung Tâm Tri Thức & Hệ Gen Cây Sắn (*Manihot esculenta*)

<div align="center">

![License](https://img.shields.io/badge/License-MIT-10b981.svg)
![Python](https://img.shields.io/badge/Python-3.11%20%7C%203.12-3776ab.svg)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688.svg)
![React](https://img.shields.io/badge/React-19.x-61dafb.svg)
![Vite](https://img.shields.io/badge/Vite-8.x-646cff.svg)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-4.x-38bdf8.svg)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ed.svg)
![Status](https://img.shields.io/badge/Status-Production_Ready-brightgreen.svg)

**Nền tảng Tin sinh học (Bioinformatics), Tra cứu Hệ gen và Trợ lý Trí tuệ Nhân tạo toàn diện cho Cây Sắn (*Manihot esculenta*)**  
*A Full-Stack Genomics, Sequence Analysis, Primer Design, Local BLAST & AI Knowledge Platform for Cassava Research and Agriculture.*

[Tổng Quan](#-tổng-quan--overview) •
[Tính Năng](#-tính-năng-chi-tiết--core-features) •
[Kiến Trúc](#-kiến-trúc-hệ-thống--system-architecture) •
[Cấu Trúc Dự Án](#-cấu-trúc-thư-mục--project-structure) •
[Cài Đặt & Chạy](#-hướng-dẫn-cài-đặt--quick-start) •
[Tài Liệu API](#-danh-sách-api--api-reference)

</div>

---

## 🌟 Tổng Quan / Overview

**Cassava Hub** là nền tảng tích hợp dữ liệu hệ gen và tri thức nông nghiệp chuyên sâu dành cho cây sắn (*Manihot esculenta* — một trong những cây lương thực và công nghiệp chiến lược trên toàn cầu). Hệ thống kết hợp cơ sở dữ liệu **36.299 gen** đã được lập chỉ mục ngoại tuyến với bộ công cụ phân tích sinh học phân tử chuyên nghiệp:

- **Tra cứu & Trình duyệt Hệ gen (Genome Browser):** Tìm kiếm tức thời trên 18 nhiễm sắc thể, tích hợp **IGV.js** trực quan hóa vị trí gen.
- **Phân tích Trình tự & Protein chuyên sâu:** Tính toán thành phần nucleotide, hàm lượng GC, nhiệt độ nóng chảy ($T_m$), tìm khung đọc mở (ORF), bảng sử dụng bộ ba mã hóa (Codon Usage / RSCU), bản đồ cắt enzyme giới hạn (Restriction Sites) và đặc tính hóa lý protein.
- **Thiết kế Mồi PCR & Kiểm tra Độ đặc hiệu (Primer Design & In-Silico Specificity):** Thuật toán nhiệt động học Nearest-Neighbor (SantaLucia 1998) kết hợp kiểm tra bắt cặp chéo trên 29.735 trình tự mã hóa (CDS).
- **Local Nucleotide BLAST:** Tìm kiếm tương đồng trình tự tốc độ cao ngay trên cơ sở dữ liệu cục bộ mà không phụ thuộc mạng.
- **Bách khoa Giống & Bệnh hại Sắn:** Cẩm nang nhận diện bệnh khảm lá sắn (CMD), chổi rồng, thối củ, cháy lá vi khuẩn và các giống sắn chủ lực (KM94, KM140, KM419, HN3, HN5, HLS11...).
- **Trợ lý AI Đa phương thức (Gemini AI):** Tư vấn kỹ thuật canh tác, giải đáp sinh học phân tử và chẩn đoán bệnh qua hình ảnh lá/thân/củ.

---

## 🚀 Tính Năng Chi Tiết / Core Features

### 🧬 1. Tra Cứu Hệ Gen & Phân Tích Đa Chiều (`/tra-cuu-gen`)
- **36.299 gen *Manihot esculenta* (NCBI RefSeq, M.esculenta_v8):** Tìm kiếm siêu tốc (`< 5ms`) theo NCBI Gene UID (VD: `110609238`), mã LOC (VD: `LOC110609003`), Ký hiệu gen (Gene Symbol), Nhiễm sắc thể (`Chr 1` – `Chr 18`) hoặc từ khóa chức năng.
- **Trình duyệt IGV.js tương tác:** Hiển thị trực tiếp tọa độ nhiễm sắc thể, phóng to/thu nhỏ vùng trình tự nucleotide.
- **Phân tích Trình tự DNA/RNA & Protein:**
  - Thành phần phần trăm `A`, `T`, `G`, `C`, tỷ lệ `GC%`, `AT%`, phân bố GC theo cửa sổ trượt (GC Sliding Window).
  - Tạo chuỗi bổ sung đảo ngược (*Reverse Complement*), phiên mã mRNA và dịch mã 3 khung đọc (*3-Frame Translation*).
  - Tự động phát hiện các khung đọc mở (**ORF Finder**) trên cả mạch thuận (`+`) và mạch ngược (`-`).
  - Thống kê tần suất sử dụng bộ ba mã hóa (**Codon Usage & RSCU**).
  - Lập bản đồ vị trí cắt của các **Enzyme giới hạn** phổ biến (`EcoRI`, `BamHI`, `HindIII`, `TaqI`, `NotI`, `XhoI`...).
  - Tính toán chỉ số hóa lý Protein: Khối lượng phân tử (MW), Điểm đẳng điện ($pI$), Chỉ số bất ổn định (Instability Index), GRAVY, Aromaticity và cấu trúc bậc hai dự đoán (Helix, Turn, Sheet).
- **Tích hợp Dữ liệu Mở rộng:** Vùng bảo tồn chức năng (**Conserved Protein Domains**), mạng lưới tương tác protein (**STRING-DB**), biểu hiện gen (**GEO Expression**) và tài liệu khoa học (**PubMed Literature**).
- **Phân tích Tệp Hàng loạt (Batch Upload) & Workspace:** Tải lên tệp `.csv`, `.xlsx`, `.xls` để tự động nhận diện mã gen, thống kê dữ liệu khuyết và tải xuống FASTA hàng loạt.

### 🧪 2. Thiết Kế Mồi PCR & Kiểm Tra Độ Đặc Hiệu (`/thiet-ke-moi`)
- **Thiết kế cặp mồi tự động (Forward & Reverse Primer):**
  - Tùy chỉnh kích thước sản phẩm khuếch đại (Amplicon size), chiều dài mồi (`Min` / `Opt` / `Max`), ngưỡng nhiệt độ nóng chảy $T_m$, hàm lượng `GC%` và độ lệch $\Delta T_m$ tối đa.
  - Tính toán $T_m$ chính xác bằng mô hình nhiệt động học **Nearest-Neighbor ($\Delta H^\circ, \Delta S^\circ$ - SantaLucia 1998)** có hiệu chỉnh nồng độ muối $[Na^+]$.
  - Đánh giá khóa GC đầu 3' (*GC Clamp*), điểm phạt tự bắt cặp (*Self-Complementarity / Hairpin / 3' Dimer*) và xếp hạng cặp mồi tối ưu.
- **Kiểm tra Độ đặc hiệu In-Silico (Primer-BLAST):**
  - Quét cặp mồi trên 29.735 trình tự mã hóa (CDS, chưa gồm intron và vùng liên gen) để phát hiện sản phẩm mục tiêu (*On-target*) và cảnh báo các vị trí bắt cặp ngoài ý muốn (*Off-target amplicons*) theo số lỗi bắt cặp (*mismatch*) cho phép.
  - Sơ đồ trực quan hóa vị trí cặp mồi và vùng khuếch đại trên trình tự mẫu.

### 🔍 3. Tìm Kiếm Tương Đồng Trình Tự — Local BLAST (`/blast`)
- **Thuật toán Seed-and-Extend nội bộ:** Đối chiếu trình tự truy vấn (FASTA hoặc chuỗi thô) với 29.735 trình tự mã hóa (CDS) của sắn lưu cục bộ; căn hàng không chèn khoảng trống.
- **Tùy chỉnh Tham số Linh hoạt:** Lọc theo nhiễm sắc thể, ngưỡng kỳ vọng (*E-value cutoff*), kích thước từ hạt giống (*Word size*) và số lượng kết quả tối đa (*Max hits*).
- **Trực quan hóa Kết quả:** Bảng điểm *Bit score*, *E-value*, *% Identity*, chiều dài gióng hàng (*Alignment length*), biểu đồ thanh độ bao phủ và khung xem đối chiếu từng cặp base (`Query` vs `Subject`).

### 🌾 4. Bách Khoa Giống Sắn & Sâu Bệnh Hại (`/giong-cay` & `/benh-cay`)
- **Danh mục Giống Sắn (`/giong-cay`):** Thông tin nguồn gốc, thời gian sinh trưởng, năng suất củ tươi, hàm lượng tinh bột, khả năng chống chịu và vùng trồng khuyến nghị cho các giống phổ biến (`KM94`, `KM140`, `KM419`, `HN1`, `HN3`, `HN5`, `HLS11`, `BK`...).
- **Cẩm nang Bệnh hại (`/benh-cay`):** Hồ sơ chi tiết về tác nhân gây bệnh (virus, vi khuẩn, nấm, phytoplasma), triệu chứng điển hình trên lá/thân/củ, cơ chế lây truyền và phác đồ quản lý dịch hại tổng hợp (IPM).

### 🤖 5. Trợ Lý AI Chuyên Gia Sắn (`/tro-chuyen-ai`)
- Tích hợp mô hình **Google Gemini (`gemini-3.6-flash`)** hỗ trợ hội thoại đa lượt (*multi-turn*) bằng Tiếng Việt và Tiếng Anh.
- **Chẩn đoán qua Hình ảnh (Multimodal Vision):** Cho phép tải lên ảnh chụp lá, thân hoặc củ sắn (`JPEG`, `PNG`, `WebP` tối đa 5MB) để AI phân tích triệu chứng và gợi ý hướng xử lý.
- **Bộ nhớ đệm Thông minh (`qa_cache.db`):** Lưu trữ và truy xuất nhanh các câu hỏi – trả lời phổ biến, giảm độ trễ và tiết kiệm tài nguyên API.

### 🔐 6. Xác Thực Người Dùng & Đa Ngôn Ngữ
- **Xác thực bảo mật (`/login`, `/register`):** Đăng ký tài khoản kèm xác thực mã **OTP qua Email (SMTP)**, mã hóa mật khẩu với `bcrypt` và cấp phát **JWT Bearer Token**.
- **Đa ngôn ngữ (i18n):** Chuyển đổi mượt mà giữa **Tiếng Việt (`vi`)** và **Tiếng Anh (`en`)** trên toàn bộ giao diện.

---

## 🏗️ Kiến Trúc Hệ Thống / System Architecture

```mermaid
flowchart TD
    Client["Trình duyệt Người dùng (Browser)"] -->|HTTP / HTTPS| Proxy["Nginx Reverse Proxy (Port 80)"]
    
    subgraph Frontend_Layer ["Frontend SPA (React 19 + Vite + Tailwind v4)"]
        Proxy -->|/| UI["Giao diện Web (Gene Lookup, Primer, BLAST, Chat AI)"]
        UI --> IGV["IGV.js Genome Browser"]
    end

    subgraph Backend_Layer ["Backend API (FastAPI + Uvicorn / Gunicorn)"]
        Proxy -->|/api/*| API["FastAPI Router Gateway"]
        API --> AuthRouter["/api/auth (JWT + OTP Email)"]
        API --> GenesRouter["/api/genes (Genomics + BLAST + Primer)"]
        API --> WorkspaceRouter["/api/sequence & /api/workspace"]
        API --> ChatRouter["/api/chat (Gemini Multimodal AI)"]
    end

    subgraph Data_Compute_Layer ["Data & Bioinformatics Engine"]
        GenesRouter --> BioEngine["Biopython + Primer Designer + Local BLAST"]
        BioEngine --> GeneCacheDB[("SQLite: gene_cache.db + gene_sequences.db\n36,299 Genes, 29,735 CDS")]
        AuthRouter --> AppDB[("PostgreSQL / SQLite: gene_cache.db\nUsers & OTP Verification")]
        ChatRouter --> ChatCacheDB[("SQLite: qa_cache.db\nCached AI Q&A")]
        API -.->|Optional Cache| Redis[("Redis 7 Cache")]
        BioEngine -.->|Online Fallback| External["NCBI Entrez / UniProt / STRING-DB"]
        ChatRouter -.->|AI Inference| Gemini["Google Gemini API"]
    end
```

### ⚡ Dữ liệu cục bộ
- `gene_cache.db`: danh mục 36.299 gen (tên, mô tả, nhiễm sắc thể).
- `gene_sequences.db`: 29.735 trình tự mã hóa thật, tải từ NCBI RefSeq bằng `backend/scripts/import_cds.py`.

Tra cứu gen, phân tích trình tự, thiết kế mồi và BLAST chạy trên hai tệp này, không cần Internet. Miền chức năng protein, gen không có trong danh mục và bản đồ IGV.js cần mạng. Gen không có trình tự mã hóa (RNA không mã hóa, gen giả) sẽ báo chưa có dữ liệu, hệ thống không tự tạo trình tự thay thế.

---

## 📂 Cấu Trúc Thư Mục / Project Structure

```text
ĐATN/
├── backend/                        # Dịch vụ Backend FastAPI (Python)
│   ├── api/
│   │   └── routers/
│   │       ├── auth.py             # Đăng ký, xác thực OTP, đăng nhập JWT, thông tin user
│   │       ├── chat.py             # API Trợ lý AI Gemini (văn bản + hình ảnh) & cache Q&A
│   │       ├── contact.py          # Nhận tin nhắn từ trang Liên hệ (đọc bằng scripts/contact_messages.py)
│   │       ├── expression.py       # Dữ liệu biểu hiện gen nội bộ, chỉ tài khoản được cấp quyền
│   │       ├── genes.py            # API Tra cứu gen, phân tích chuỗi, BLAST, thiết kế mồi PCR
│   │       └── workspace.py        # API Phân tích trình tự tùy chỉnh & tải FASTA hàng loạt
│   ├── core/
│   │   └── security.py             # Mã hóa bcrypt, khởi tạo JWT, sinh và gửi OTP qua SMTP
│   ├── db/
│   │   ├── database.py             # Kết nối SQLAlchemy (PostgreSQL / SQLite)
│   │   └── models.py               # Mô hình bảng User, EmailVerification
│   ├── scripts/                    # Công cụ tiền xử lý dữ liệu & sinh dữ liệu ngoại tuyến
│   ├── services/                   # Logic nghiệp vụ & tích hợp dữ liệu sinh học
│   │   ├── advanced_seq_service.py # Phân tích hóa lý DNA/RNA/Protein, ORF, Codon, Enzyme
│   │   ├── advanced_tools.py       # Thống kê cơ sở dữ liệu hệ thống
│   │   ├── blast_service.py        # Công cụ Local BLAST & kiểm tra độ đặc hiệu Primer-BLAST
│   │   ├── chat_cache.py           # Quản lý SQLite cache cho câu hỏi AI
│   │   ├── gene_cache.py           # Truy vấn tốc độ cao & bộ đệm RAM cho 36,299 gen sắn
│   │   ├── sequence_store.py       # Đọc 29,735 trình tự mã hóa thật từ gene_sequences.db
│   │   ├── ncbi_service.py         # Tích hợp NCBI Entrez, PubMed, STRING-DB, GEO & Offline DB
│   │   └── primer_designer.py      # Thuật toán thiết kế mồi PCR (SantaLucia Nearest-Neighbor)
│   ├── main.py                     # Điểm khởi chạy ứng dụng FastAPI & cấu hình CORS
│   ├── requirements.txt            # Danh sách thư viện Python
│   └── Dockerfile                  # Cấu hình đóng gói container cho Backend
│
├── frontend/                       # Ứng dụng Khách (React 19 + Vite 8 + Tailwind CSS 4)
│   ├── public/                     # Tài nguyên tĩnh (favicon, hình ảnh minh họa)
│   ├── src/
│   │   ├── assets/                 # Hình ảnh và biểu tượng nội bộ
│   │   ├── components/             # Các thành phần giao diện tái sử dụng (Layout, Navbar, Modal...)
│   │   ├── providers/              # Trạng thái đăng nhập (AuthProvider)
│   │   ├── data/                   # Dữ liệu chuẩn hóa về giống sắn và bệnh hại
│   │   ├── locales/                # Từ điển đa ngôn ngữ Tiếng Việt (vi) & Tiếng Anh (en)
│   │   ├── pages/                  # Các trang chức năng chính:
│   │   │   ├── home/               # Trang chủ tổng quan
│   │   │   ├── gene-lookup/        # Tra cứu gen, IGV.js, phân tích trình tự & tải tệp CSV/Excel
│   │   │   ├── primer-design/      # Công cụ thiết kế mồi PCR & kiểm tra độ đặc hiệu
│   │   │   ├── blast/              # Công cụ gióng hàng trình tự Local BLAST
│   │   │   ├── varieties/          # Danh mục giống sắn
│   │   │   ├── diseases/           # Bách khoa bệnh hại cây sắn
│   │   │   ├── chat-ai/            # Trợ lý AI thông minh
│   │   │   └── auth/               # Đăng nhập & Đăng ký tài khoản
│   │   ├── App.jsx                 # Định tuyến ứng dụng (React Router v7)
│   │   └── main.jsx                # Điểm gắn kết React DOM
│   └── package.json                # Cấu hình dependencies và scripts cho Frontend
│
├── data/                           # Dữ liệu thô và tập tin tham chiếu sinh học
├── .env.example                    # Mẫu biến môi trường cho hệ thống
├── docker-compose.yml              # Cấu hình triển khai Docker (Postgres, Redis, Backend, Nginx)
├── nginx.conf                      # Cấu hình Reverse Proxy và phục vụ tệp tĩnh
└── README.md                       # Tài liệu hướng dẫn dự án
```

---

## 💻 Công Nghệ Sử Dụng / Tech Stack

| Phân hệ | Công nghệ & Thư viện | Vai trò |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite 8, React Router v7 | Xây dựng Single Page Application (SPA) tốc độ cao |
| **UI & Styling** | Tailwind CSS v4, Framer Motion, React Icons | Giao diện hiện đại, hiệu ứng chuyển động mượt mà |
| **Bio-Visualization** | IGV.js (`v3.8`) | Trình duyệt nhiễm sắc thể tương tác |
| **Đa ngôn ngữ** | `i18next`, `react-i18next` | Chuyển đổi ngôn ngữ tức thời (Tiếng Việt / Tiếng Anh) |
| **Backend API** | FastAPI, Uvicorn, Gunicorn | RESTful API bất đồng bộ hiệu năng cao |
| **Tin sinh học** | Biopython (`Bio.Seq`, `ProtParam`), Pandas, NumPy | Tính toán trình tự nucleotide, đặc tính protein, xử lý bảng dữ liệu |
| **Trí tuệ Nhân tạo** | Google GenAI SDK (`gemini-3.6-flash`) | Tư vấn nông nghiệp & nhận diện bệnh trên ảnh chụp |
| **Cơ sở dữ liệu** | SQLite3 (Indexed Cache), PostgreSQL 16, Redis 7 | Lưu trữ hệ gen ngoại tuyến, quản lý người dùng và bộ nhớ đệm |
| **Bảo mật** | PyJWT, Passlib (`bcrypt`), SMTP TLS | Xác thực JWT, băm mật khẩu an toàn và gửi mã OTP qua email |
| **Hạ tầng** | Docker, Docker Compose, Nginx Alpine | Đóng gói dịch vụ và cân bằng tải môi trường Production |

---

## 🛠️ Hướng Dẫn Cài Đặt / Quick Start

### Yêu Cầu Hệ Thống (Prerequisites)
- **Python:** `>= 3.11` (khuyến nghị `3.11` hoặc `3.12`)
- **Node.js:** `>= 20.x` và `npm`
- **Docker & Docker Compose:** *(Tùy chọn, nếu triển khai bằng container)*

---

### Cách 1: Chạy Môi Trường Phát Triển Cục Bộ (Local Development)

#### Bước 1: Sao chép mã nguồn (Clone repository)
```bash
git clone https://github.com/phamthien9334-bit/-ATN.git
cd -ATN
```

#### Bước 2: Khởi chạy Backend (FastAPI)
Mở terminal đầu tiên và thực hiện:

```powershell
# Di chuyển vào thư mục backend
cd backend

# Tạo môi trường ảo Python (khuyến nghị)
python -m venv .venv

# Kích hoạt môi trường ảo:
# - Trên Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# - Trên Linux / macOS:
# source .venv/bin/activate

# Cài đặt các thư viện phụ thuộc
python -m pip install -r requirements.txt

# Tải trình tự mã hóa thật từ NCBI (chỉ cần chạy một lần, cần mạng)
python scripts/import_cds.py

# Khởi chạy máy chủ FastAPI tại cổng 8000
python -m uvicorn main:app --reload --port 8000
```
> 💡 **Lưu ý:** Để sử dụng tính năng **Chat AI**, hãy thiết lập biến môi trường `GEMINI_API_KEY` trong tệp `.env` hoặc trên terminal trước khi chạy backend. Nếu chưa cấu hình đủ `SMTP_HOST`, `SMTP_USER` và `SMTP_PASSWORD`, mã OTP khi đăng ký tài khoản sẽ được ghi vào log của Backend để thuận tiện kiểm thử; khi đã cấu hình SMTP, mã OTP không được ghi ra log. Có thể đặt thêm `NCBI_API_KEY` (không bắt buộc) để tăng giới hạn truy vấn NCBI.

#### Bước 3: Khởi chạy Frontend (Vite + React)
Mở một terminal thứ hai và thực hiện:

```powershell
# Di chuyển vào thư mục frontend
cd frontend

# Cài đặt dependencies
npm ci

# Chạy máy chủ phát triển Vite
npm run dev
```

#### Bước 4: Truy cập ứng dụng
- **Giao diện người dùng (Frontend):** [http://localhost:5173/](http://localhost:5173/)
- **Backend API Root:** [http://127.0.0.1:8000/](http://127.0.0.1:8000/)
- **Tài liệu tương tác Swagger UI:** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- **Tài liệu ReDoc:** [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)

---

### Cách 2: Triển Khai Production với Docker Compose

1. **Tạo và cấu hình tệp `.env`** từ tệp mẫu:
   ```bash
   cp .env.example .env
   ```
   Cập nhật đầy đủ các biến bắt buộc trong `.env`:
   ```env
   POSTGRES_DB=cassava_db
   POSTGRES_USER=cassava_user
   POSTGRES_PASSWORD=mat-khau-postgres-manh
   ALLOWED_ORIGINS=http://localhost,https://ten-mien-cua-ban.vn
   JWT_SECRET_KEY=chuoi-bi-mat-jwt-ngau-nhien
   GEMINI_API_KEY=khoa-api-google-gemini-cua-ban
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=email-cua-ban@gmail.com
   SMTP_PASSWORD=mat-khau-ung-dung-smtp
   ```

2. **Đóng gói bản dựng Frontend (Production Build):**
   ```bash
   cd frontend
   npm ci
   npm run build
   cd ..
   ```

3. **Chép dữ liệu gen** vào `backend/data/` (thư mục này được gắn vào container nên dữ liệu không mất khi build lại):
   ```bash
   mkdir -p backend/data
   cp backend/gene_cache.db backend/gene_sequences.db backend/data/
   # Chỉ khi dùng dữ liệu biểu hiện nội bộ:
   # cp backend/expression.db backend/data/
   ```

4. **Khởi chạy toàn bộ cụm dịch vụ (PostgreSQL + Redis + FastAPI Gunicorn + Nginx):**
   ```bash
   docker compose up --build -d
   ```
   Hệ thống sẽ sẵn sàng phục vụ tại địa chỉ: [http://localhost](http://localhost) (Cổng `80`).

---

## 📡 Danh Sách API / API Reference

### 1. Hệ thống & Xác thực (`System & Auth`)
| Phương thức | Endpoint | Mô tả |
| :---: | :--- | :--- |
| `GET` | `/api/status` | Kiểm tra trạng thái hoạt động của dịch vụ Backend |
| `POST` | `/api/auth/register` | Đăng ký tài khoản mới và gửi mã xác nhận OTP qua email |
| `POST` | `/api/auth/verify` | Xác thực tài khoản bằng mã OTP (hiệu lực 10 phút) |
| `POST` | `/api/auth/login` | Đăng nhập và nhận `access_token` (JWT Bearer) |
| `GET` | `/api/auth/me` | Lấy thông tin hồ sơ người dùng hiện tại (yêu cầu Bearer Token) |

### 2. Tra cứu Hệ Gen & Phân tích Sinh học (`Genes & Genomics`)
| Phương thức | Endpoint | Mô tả |
| :---: | :--- | :--- |
| `GET` | `/api/genes/all` | Lấy danh sách gen phân trang (`page`, `limit`, lọc theo `chromosome`, `search`) |
| `GET` | `/api/genes/search` | Tìm kiếm gen theo từ khóa `q`, trường dữ liệu `field` (`all`, `symbol`, `locus`, `description`, `uid`) |
| `GET` | `/api/genes/chromosomes` | Danh sách các nhiễm sắc thể và số lượng gen tương ứng |
| `GET` | `/api/genes/stats` | Thống kê tổng số gen, trình tự FASTA và lượt tìm kiếm đã lưu trữ |
| `GET` | `/api/genes/{gene_id}` | Chi tiết thông tin một gen theo UID, Locus Tag hoặc Gene Symbol |
| `GET` | `/api/genes/{gene_id}/fasta` | Truy xuất trình tự nucleotide định dạng FASTA của gen |
| `GET` | `/api/genes/{gene_id}/analyze` | Phân tích toàn diện trình tự gen (GC%, $T_m$, ORF, Codon, Enzyme, Protein) |
| `GET` | `/api/genes/{gene_id}/domains` | Danh sách các miền cấu trúc bảo tồn (Conserved Protein Domains) |
| `GET` | `/api/genes/{gene_name}/literature` | Các công trình nghiên cứu liên quan từ PubMed |
| `GET` | `/api/genes/{gene_name}/network` | Mạng lưới tương tác protein – protein từ STRING-DB |
| `GET` | `/api/genes/{gene_name}/expression` | Dữ liệu biểu hiện gen qua các điều kiện sinh học (GEO) |

### 3. Thiết kế Mồi PCR, Local BLAST & Workspace (`Tools & Workspace`)
| Phương thức | Endpoint | Mô tả |
| :---: | :--- | :--- |
| `POST` | `/api/genes/primer-design` | Thiết kế cặp mồi PCR tối ưu theo các ngưỡng $T_m$, GC%, kích thước sản phẩm |
| `POST` | `/api/genes/primer-specificity` | Kiểm tra độ đặc hiệu của cặp mồi trên các trình tự mã hóa của sắn (*In-Silico PCR*) |
| `POST` | `/api/genes/blast` | Chạy gióng hàng trình tự Local Nucleotide BLAST trên các trình tự mã hóa của sắn |
| `POST` | `/api/genes/analyze-file` | Tải lên tệp `.csv`, `.xlsx`, `.xls` để tự động phát hiện và tra cứu danh sách gen |
| `POST` | `/api/genes/analyze-sequence` | Phân tích trình tự DNA/RNA tùy chỉnh do người dùng nhập vào |
| `POST` | `/api/workspace/bulk-fasta` | Tải xuống trình tự FASTA hàng loạt cho danh sách mã gen (tối đa 20 gen/lần) |

### 4. Trợ lý Trí tuệ Nhân tạo (`AI Assistant`)
| Phương thức | Endpoint | Mô tả |
| :---: | :--- | :--- |
| `POST` | `/api/chat/search` | Tìm kiếm nhanh câu trả lời trong bộ nhớ đệm câu hỏi thường gặp |
| `POST` | `/api/chat/generate` | Sinh câu trả lời chuyên sâu từ Gemini AI (hỗ trợ lịch sử hội thoại & đính kèm ảnh) |

---

## 🧪 Kiểm Thử & Đảm Bảo Chất Lượng / Verification Commands

Trước khi đóng gói hoặc đẩy mã nguồn lên môi trường Production, bạn có thể kiểm tra chất lượng mã nguồn với các lệnh sau:

```bash
# Chạy bộ kiểm thử tự động Backend (pytest)
cd backend
python -m pytest -v

# Kiểm tra quy chuẩn mã nguồn (ESLint) và đóng gói bản dựng Frontend
cd ../frontend
npm run lint
npm run build

# Chạy bộ kiểm thử Backend không cần pytest
cd ../backend
python -m unittest discover tests

# Kiểm tra phản hồi của Backend API
curl http://127.0.0.1:8000/api/status
```

---

## 📄 Giấy Phép & Nguồn Dữ Liệu Khoa Học / License & Attribution

Dự án được phát hành theo giấy phép mã nguồn mở **[MIT License](LICENSE)**.

**Nguồn dữ liệu tham chiếu khoa học:**
- **NCBI Gene & Nucleotide (Entrez):** Dữ liệu hệ gen tham chiếu *Manihot esculenta* (TaxID: `3983`).
- **NCBI RefSeq `GCF_001659605.2` (M.esculenta_v8):** Trình tự mã hóa (CDS) và tọa độ gen.
- **UniProtKB & InterPro:** Thông tin chức năng protein và vùng bảo tồn (Conserved Domains).
- **STRING-DB & NCBI GEO:** Dữ liệu tương tác protein và biểu hiện gen.

---

<div align="center">
  <b>Phát triển phục vụ Nghiên cứu Công nghệ Sinh học & Nông nghiệp Bền vững.</b><br/>
  <i>Developed with ❤️ for Cassava Genomics & Agricultural Research.</i>
</div>
