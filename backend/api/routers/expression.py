from fastapi import APIRouter, HTTPException, Response, status

from services import expression_store

router = APIRouter(prefix="/api/expression", tags=["Expression"])


@router.get("/{gene_id}")
def get_gene_expression(gene_id: str, response: Response):
    data = expression_store.get_expression(gene_id)
    if data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không có dữ liệu biểu hiện cho gen này.",
        )
    return data
