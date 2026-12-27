from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

from services import document_store

router = APIRouter(prefix="/api/documents", tags=["Documents"])


# HEAD lets the page ask whether the server holds a file before it opens it.
@router.get("/{file_id}")
@router.head("/{file_id}", include_in_schema=False)
def get_document(file_id: str, download: bool = Query(False), name: str = Query("", max_length=150)):
    """Serve a library PDF. It opens in the browser's reader unless `download` is set."""
    path = document_store.find(file_id)
    if path is None:
        raise HTTPException(status_code=404, detail="Tài liệu này chưa có trên máy chủ.")
    filename = "".join(c for c in name if c.isalnum() or c in " ._-()").strip() or file_id
    return FileResponse(
        path,
        media_type="application/pdf",
        filename=f"{filename}.pdf",
        content_disposition_type="attachment" if download else "inline",
        headers={"Cache-Control": "public, max-age=86400"},
    )
