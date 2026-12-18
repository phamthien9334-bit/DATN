import logging

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from core.rate_limit import RateLimit, client_ip
from services import ncbi_service
logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["Workspace"])

MAX_BULK_GENES = 20
# Each request fetches up to 20 sequences from outside sources.
_bulk_downloads = RateLimit(limit=10, seconds=60, name="bulk_fasta")

class BulkFastaRequest(BaseModel):
    gene_ids: list[str | int] = Field(..., max_length=500)

@router.post("/workspace/bulk-fasta")
def bulk_fasta_download(req: BulkFastaRequest, request: Request):
    _bulk_downloads.use(client_ip(request))
    results = []
    for gid in req.gene_ids[:MAX_BULK_GENES]:
        try:
            fasta = ncbi_service.get_fasta(str(gid))
            results.append({"gene_id": gid, "fasta": fasta.get("fasta", ""), "gene_name": fasta.get("gene_name", gid)})
        except ncbi_service.SequenceNotFoundError:
            results.append({"gene_id": gid, "fasta": "", "error": "Chưa có trình tự cho gen này."})
        except ncbi_service.ExternalSourceError as e:
            logger.warning("Bulk FASTA for %s failed: %s", gid, e)
            results.append({"gene_id": gid, "fasta": "", "error": "Nguồn dữ liệu bên ngoài đang lỗi. Vui lòng thử lại sau."})
    return {"results": results}
