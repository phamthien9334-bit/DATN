import logging

from fastapi import APIRouter
from pydantic import BaseModel
from services import ncbi_service
logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["Workspace"])

class BulkFastaRequest(BaseModel):
    gene_ids: list

@router.post("/workspace/bulk-fasta")
def bulk_fasta_download(req: BulkFastaRequest):
    results = []
    for gid in req.gene_ids[:20]:
        try:
            fasta = ncbi_service.get_fasta(str(gid))
            results.append({"gene_id": gid, "fasta": fasta.get("fasta", ""), "gene_name": fasta.get("gene_name", gid)})
        except ncbi_service.ExternalSourceError as e:
            logger.warning("Bulk FASTA for %s failed: %s", gid, e)
            results.append({"gene_id": gid, "fasta": "", "error": str(e)})
    return {"results": results}
