import base64
import logging
import os
import re
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Request, status
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, Field

from core.rate_limit import RateLimit, client_ip
from services import chat_cache
from services import gene_cache
router = APIRouter(prefix="/api/chat", tags=["Chat"])
logger = logging.getLogger(__name__)

# Tried in order: the second one is faster and answers when the first is slow or busy.
GEMINI_MODELS = ("gemini-3.6-flash", "gemini-3.5-flash-lite")
GEMINI_TIMEOUT_MS = 40_000
MAX_HISTORY_MESSAGES = 12
# Each answer spends the project's Gemini quota.
_answers_per_minute = RateLimit(limit=10, seconds=60, name="chat_minute")
_answers_per_day = RateLimit(limit=100, seconds=24 * 3600, name="chat_day")
MAX_IMAGE_BYTES = 5 * 1024 * 1024
IMAGE_DATA_URL_PATTERN = re.compile(
    r"^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$"
)


class CacheSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=8000)
    language: str = Field(default="vi", max_length=10)


class ChatHistoryMessage(BaseModel):
    role: Literal["user", "model"]
    content: str = Field(min_length=1, max_length=8000)


class GenerateChatRequest(BaseModel):
    message: str = Field(default="", max_length=8000)
    history: list[ChatHistoryMessage] = Field(default_factory=list, max_length=MAX_HISTORY_MESSAGES)
    image: str | None = Field(default=None, max_length=MAX_IMAGE_BYTES * 2)
    language: str = Field(default="vi", max_length=10)


def _image_part(data_url: str) -> types.Part:
    match = IMAGE_DATA_URL_PATTERN.fullmatch(data_url)
    if not match:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unsupported image format.",
        )

    encoded_data = match.group(2)
    if len(encoded_data) > (MAX_IMAGE_BYTES * 4 // 3) + 4:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image is too large.",
        )

    try:
        image_bytes = base64.b64decode(encoded_data, validate=True)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid image data.",
        ) from error

    return types.Part.from_bytes(data=image_bytes, mime_type=match.group(1))


def _validate_history(history: list[ChatHistoryMessage]) -> None:
    for index, item in enumerate(history):
        expected_role = "user" if index % 2 == 0 else "model"
        if item.role != expected_role:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Chat history must alternate user and model messages.",
            )

    if len(history) % 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Chat history must end with a model message.",
        )


def _system_instruction(language: str) -> str:
    response_language = "Vietnamese" if language.lower().startswith("vi") else "English"
    return (
        "You are Cassava Hub's expert assistant for cassava (Manihot esculenta). "
        "Give accurate, practical, well-structured Markdown answers. State uncertainty "
        "when evidence is limited and recommend expert confirmation for high-stakes advice. "
        "Cassava witches' broom disease in Southeast Asia is now linked to the fungus Ceratobasidium "
        "theobromae, not a phytoplasma. Never recommend Benomyl, carbendazim, paraquat or 2,4-D, which are "
        "not permitted in Vietnam, and tell users to check that a pesticide is registered for cassava. "
        "Never call raw or unprocessed cassava safe to eat. "
        f"Respond in {response_language}."
    )


def _offline_knowledge_fallback(message: str, language: str, has_image: bool = False) -> str:
    """Provide a helpful offline response using local QA cache and gene database when Gemini is unavailable."""
    is_vi = language.lower().startswith("vi")
    query = (message or "").strip()

    if query:
        cached = chat_cache.search_qa(query, language)
        if cached:
            return cached["answer"]

        gene_hits = gene_cache.search_local_genes(query, limit=3)
        if gene_hits:
            if is_vi:
                lines = [f"### Kết quả tra cứu gen liên quan đến **\"{query}\"** trong CSDL Cassava Hub:\n"]
                for g in gene_hits:
                    lines.append(
                        f"- **{g.get('name') or g.get('uid')}** (UID: `{g.get('uid')}`, NST: `{g.get('chromosome') or 'N/A'}`): "
                        f"{g.get('description') or 'Gen mã hóa protein trên Manihot esculenta.'}"
                    )
                lines.append(
                    "\n*Bạn có thể mở mục **Tra cứu Gen** (`/tra-cuu-gen`) để xem trình tự FASTA, "
                    "bản đồ IGV.js, thiết kế mồi PCR và chạy Local BLAST cho các gen này.*"
                )
                return "\n".join(lines)
            lines = [f"### Cassava Hub Local Gene Matches for **\"{query}\"**:\n"]
            for g in gene_hits:
                lines.append(
                    f"- **{g.get('name') or g.get('uid')}** (UID: `{g.get('uid')}`, Chr: `{g.get('chromosome') or 'N/A'}`): "
                    f"{g.get('description') or 'Protein-coding gene in Manihot esculenta.'}"
                )
            return "\n".join(lines)

    if has_image:
        if is_vi:
            return (
                "### Hướng dẫn nhận diện triệu chứng bệnh sắn qua hình ảnh\n\n"
                "Hiện tại dịch vụ Gemini Vision trực tuyến chưa được cấu hình khóa API (`GEMINI_API_KEY`), "
                "dưới đây là các dấu hiệu chẩn đoán nhanh từ Cẩm nang Bệnh hại Cassava Hub:\n\n"
                "1. **Bệnh Khảm Lá Sắn (CMD - *Cassava Mosaic Disease*):** Phiến lá xuất hiện các mảng xanh đậm - vàng nhạt "
                "xen kẽ, lá cong queo, biến dạng, cây còi cọc. Môi giới truyền bệnh là bọ phấn trắng (*Bemisia tabaci*). "
                "Giống kháng khuyến nghị: **HN1, HN3, HN5**.\n"
                "2. **Bệnh Chổi Rồng (CWBD - *Cassava Witches' Broom*):** Đọt non mọc cụm chồi dày đặc như chổi, lóng thân ngắn, "
                "lá nhỏ vàng úa, bó mạch củ hóa nâu.\n"
                "3. **Bệnh Cháy Lá Vi Khuẩn (CBB - *Xanthomonas axonopodis*):** Đốm góc cạnh thấm nước trên lá, tiết dịch vàng "
                "dưới mặt lá, gây héo rũ ngọn.\n"
                "4. **Bệnh Thối Củ (*Phytophthora / Fusarium*):** Củ mềm nhũn, có mùi chua/hôi, mô củ chuyển màu nâu đen ở vùng đất ngập úng."
            )
        return (
            "### Cassava Visual Disease Identification Guide\n\n"
            "Online Gemini Vision is currently running in offline mode (`GEMINI_API_KEY` not configured). "
            "Key diagnostic indicators from the Cassava Hub encyclopedia:\n\n"
            "- **Cassava Mosaic Disease (CMD):** Chlorotic yellow-green mosaic patches, leaf distortion, and stunting transmitted by whiteflies (*Bemisia tabaci*). Resistant varieties: **HN1, HN3, HN5**.\n"
            "- **Cassava Witches' Broom (CWBD):** Proliferation of axillary shoots with short internodes and small yellowish leaves.\n"
            "- **Cassava Bacterial Blight (CBB):** Angular water-soaked leaf spots, gum exudation, and dieback.\n"
            "- **Root Rot (*Phytophthora / Fusarium*):** Brown-black discoloration and soft rot in poorly drained soils."
        )

    if is_vi:
        return (
            "### Trợ lý Tri thức Cassava Hub (Chế độ Cơ sở dữ liệu Nội bộ)\n\n"
            "Tôi có thể hỗ trợ bạn tra cứu các chủ đề trọng tâm về cây sắn (*Manihot esculenta*):\n\n"
            "- **Giống sắn chủ lực:** `KM94`, `KM140`, `KM419`, `HLS11`, `BK`, và các giống kháng bệnh khảm lá `HN1`, `HN3`, `HN5`.\n"
            "- **Sâu bệnh hại & Phòng trừ (IPM):** Bệnh khảm lá sắn (CMD - gen kháng `MeCMD2`), bệnh chổi rồng, cháy lá vi khuẩn, thán thư và thối củ.\n"
            "- **Tin sinh học & Hệ gen:** Nhập tên gen hoặc mã Locus (ví dụ: `MeGBSS1`, `LOC110609003`, `110609238`) để tra cứu thông tin từ 36.299 gen sắn.\n\n"
            "*Hãy đặt câu hỏi cụ thể về giống sắn, triệu chứng bệnh, hoặc mã gen bạn đang quan tâm!*"
        )
    return (
        "### Cassava Hub Knowledge Assistant (Local Knowledge Mode)\n\n"
        "I can assist you with *Manihot esculenta* varieties (`KM94`, `KM140`, `KM419`, `HN1`, `HN3`, `HN5`, `HLS11`), "
        "disease management (CMD, Witches' Broom, Bacterial Blight, Root Rot), and genomics lookup across 36,299 indexed cassava genes."
    )


@router.post("/search")
def search_chat_cache(req: CacheSearchRequest):
    result = chat_cache.search_qa(req.query, req.language)
    if result:
        return {"found": True, "data": result}
    return {"found": False}


@router.post("/generate")
def generate_chat_response(req: GenerateChatRequest, request: Request):
    if not req.message.strip() and not req.image:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="A message or image is required.",
        )

    _validate_history(req.history)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()

    if not api_key or api_key.startswith("replace-with-"):
        answer = _offline_knowledge_fallback(req.message, req.language, bool(req.image))
        return {"answer": answer, "source": "local_knowledge"}

    visitor = client_ip(request)
    _answers_per_minute.check(visitor)
    _answers_per_day.use(visitor)
    _answers_per_minute.add(visitor)

    contents = [
        types.Content(
            role=item.role,
            parts=[types.Part.from_text(text=item.content)],
        )
        for item in req.history
    ]

    current_parts = [
        types.Part.from_text(text=req.message.strip() or "Please analyze the attached image.")
    ]
    if req.image:
        current_parts.append(_image_part(req.image))
    contents.append(types.Content(role="user", parts=current_parts))

    client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_MS))
    answer = ""
    for model_name in GEMINI_MODELS:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=_system_instruction(req.language),
                    max_output_tokens=8192,
                ),
            )
            answer = (response.text or "").strip()
            if answer:
                break
        except (genai_errors.APIError, httpx.HTTPError) as error:
            # Try the next model; the offline fallback answers if all fail.
            logger.warning("Gemini model %s failed: %s: %s", model_name, type(error).__name__, error)

    if not answer:
        answer = _offline_knowledge_fallback(req.message, req.language, bool(req.image))
        return {"answer": answer, "source": "local_knowledge"}

    # A follow-up question only makes sense within its own conversation.
    if not req.image and not req.history and req.message.strip():
        chat_cache.save_qa(req.message.strip(), answer, req.language)

    return {"answer": answer, "source": "gemini"}
