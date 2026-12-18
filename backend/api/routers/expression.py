from fastapi import APIRouter, Depends, HTTPException, Response, status

from api.routers.auth import get_current_user
from db.models import User
from services import expression_store

router = APIRouter(prefix="/api/expression", tags=["Expression"])


def require_expression_access(user: User = Depends(get_current_user)) -> User:
    if not expression_store.has_access(user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản chưa được cấp quyền xem dữ liệu biểu hiện gen.",
        )
    return user


@router.get("/{gene_id}", dependencies=[Depends(require_expression_access)])
def get_gene_expression(gene_id: str, response: Response):
    # Confidential values: keep them out of browser and proxy caches.
    response.headers["Cache-Control"] = "no-store"
    data = expression_store.get_expression(gene_id)
    if data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không có dữ liệu biểu hiện cho gen này.",
            headers={"Cache-Control": "no-store"},
        )
    return data
