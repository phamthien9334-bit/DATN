from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import ncbi_service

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
        except Exception as e:
            results.append({"gene_id": gid, "fasta": "", "error": str(e)})
    return {"results": results}
