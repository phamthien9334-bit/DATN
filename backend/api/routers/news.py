from fastapi import APIRouter, HTTPException, Query, status

from services import news_service

router = APIRouter(prefix="/api/news", tags=["News"])


@router.get("")
def latest_news(limit: int = Query(default=100, ge=1, le=100)):
    try:
        data = news_service.get_latest()
    except news_service.NewsUnavailableError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Chưa tải được tin mới. Vui lòng thử lại sau.",
        ) from error
    return {
        "updated_at": data["updated_at"],
        "articles": data["articles"][:limit],
        "domestic": data.get("domestic", [])[:limit],
    }
