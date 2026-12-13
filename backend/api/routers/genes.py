from fastapi import APIRouter, HTTPException, Query, UploadFile, File
from pydantic import BaseModel, Field
from typing import Optional, List
import io
import pandas as pd
import re
import asyncio

import gene_cache
import ncbi_service
import advanced_seq_service
import advanced_tools
import primer_designer
import blast_service

router = APIRouter(prefix="/api/genes", tags=["Genes"])

# --- Models ---
class SequenceAnalyzeRequest(BaseModel):
    sequence: str = Field(..., min_length=1)
    gene_id: Optional[str] = "Custom"
    header: Optional[str] = "Custom Sequence"

class BlastRequest(BaseModel):
    sequence: str
    chromosome: Optional[str] = None
    max_hits: Optional[int] = 50
    e_value_cutoff: Optional[float] = 10.0
    word_size: Optional[int] = 7

class PrimerSpecificityRequest(BaseModel):
    forwardPrimer: str
    reversePrimer: str
    targetGeneId: Optional[str] = None
    minAmpliconSize: Optional[int] = 50
    maxAmpliconSize: Optional[int] = 3000
    maxMismatch: Optional[int] = 3

class PrimerDesignRequest(BaseModel):
    sequence: str
    productMinSize: int
    productMaxSize: int
    primerMinSize: int
    primerMaxSize: int
    primerOptSize: int
    primerMinTm: float
    primerMaxTm: float
    primerOptTm: float
    primerMinGC: float
    primerMaxGC: float
    maxTmDiff: float


# --- Helper for file processing ---
async def _process_uploaded_gene_file(file: UploadFile):
    if not file.filename.endswith(('.csv', '.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ định dạng CSV hoặc Excel (.xlsx, .xls)")

    try:
        contents = await file.read()
        
        if file.filename.endswith('.csv'):
            df = await asyncio.to_thread(pd.read_csv, io.BytesIO(contents))
        else:
            df = await asyncio.to_thread(pd.read_excel, io.BytesIO(contents))
            
        total_rows = len(df)
        columns = df.columns.tolist()
        missing_values = int(df.isnull().sum().sum())
        
        detected_gene_ids = await asyncio.to_thread(ncbi_service.detect_gene_ids_in_dataframe, df)
        ncbi_genes = []
        if detected_gene_ids:
            try:
                ncbi_genes = await asyncio.to_thread(ncbi_service.batch_gene_summary, detected_gene_ids)
            except Exception as e:
                print(f"NCBI batch lookup failed: {e}")
        
        return {
            "message": "Phân tích thành công!",
            "filename": file.filename,
            "total_rows": total_rows,
            "total_genes": total_rows,
            "columns": columns,
            "missing_values": missing_values,
            "detected_gene_ids": detected_gene_ids,
            "detected_count": len(detected_gene_ids),
            "ncbi_genes": ncbi_genes,
            "preview": df.head(5).fillna("").to_dict(orient="records")
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý file: {str(e)}")


# --- Static GET routes (Must come before /{param} to prevent route shadowing) ---

@router.get("/chromosomes")
def get_chromosomes():
    try:
        return gene_cache.get_chromosomes_list()
    except Exception as e:
        print(f"Error getting chromosomes: {e}")
        return []

@router.get("/search")
def search_genes(
    q: str = Query(..., min_length=1),
    field: str = Query("all"),
    limit: int = Query(50, ge=1, le=1000)
):
    try:
        genes = ncbi_service.search_genes(q, field=field, limit=limit)
        for g in genes:
            if "ncbi_url" not in g:
                g["ncbi_url"] = f"https://www.ncbi.nlm.nih.gov/gene/{g.get('uid', '')}"
        return genes
    except Exception as e:
        return [{
            "uid": q,
            "name": f"Gene {q}",
            "description": f"Lỗi tìm kiếm: {str(e)[:80]}...",
            "organism": {"scientificname": "Manihot esculenta"}
        }]

@router.get("/all")
def get_all_genes(
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=1000),
    chromosome: Optional[str] = Query(None),
    search: Optional[str] = Query(None)
):
    try:
        data = ncbi_service.get_popular_genes(
            limit=limit,
            page=page,
            search=search or "",
            chromosome=chromosome or ""
        )
        if "genes" in data:
            for g in data["genes"]:
                if "ncbi_url" not in g:
                    g["ncbi_url"] = f"https://www.ncbi.nlm.nih.gov/gene/{g.get('uid', '')}"
        return data
    except Exception as e:
        return {
            "total": 0,
            "page": page,
            "limit": limit,
            "total_pages": 1,
            "chromosome": chromosome or "all",
            "genes": [],
            "error": str(e)
        }

@router.get("/stats")
def get_gene_stats():
    try:
        return advanced_tools.get_database_stats()
    except Exception as e:
        return {
            "total_searches_cached": 0,
            "total_genes_indexed": 0,
            "total_fastas_downloaded": 0,
            "error": str(e)
        }


# --- POST Endpoints ---

@router.post("/analyze-file")
async def analyze_gene_file(file: UploadFile = File(...)):
    return await _process_uploaded_gene_file(file)

@router.post("/analyze-sequence")
def analyze_custom_sequence(req: SequenceAnalyzeRequest):
    return advanced_seq_service.analyze_sequence(
        req.sequence,
        req.gene_id or "Custom",
        req.header or "Custom Sequence"
    )

@router.post("/blast")
def blast_search(req: BlastRequest):
    try:
        return blast_service.run_nucleotide_blast(
            query_sequence=req.sequence,
            chromosome_filter=req.chromosome,
            max_hits=req.max_hits or 50,
            e_value_cutoff=req.e_value_cutoff or 10.0,
            word_size=req.word_size or 7
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/primer-specificity")
def check_primer_specificity(req: PrimerSpecificityRequest):
    try:
        return blast_service.check_primer_pair_specificity(
            forward_primer=req.forwardPrimer,
            reverse_primer=req.reversePrimer,
            target_gene_id=req.targetGeneId,
            min_amplicon_size=req.minAmpliconSize or 50,
            max_amplicon_size=req.maxAmpliconSize or 3000,
            max_primer_mismatch=req.maxMismatch or 3
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/primer-design")
def primer_design(req: PrimerDesignRequest):
    try:
        results = primer_designer.design_primers(
            sequence=req.sequence,
            product_min_size=req.productMinSize,
            product_max_size=req.productMaxSize,
            primer_min_size=req.primerMinSize,
            primer_max_size=req.primerMaxSize,
            primer_opt_size=req.primerOptSize,
            primer_min_tm=req.primerMinTm,
            primer_max_tm=req.primerMaxTm,
            primer_opt_tm=req.primerOptTm,
            primer_min_gc=req.primerMinGC,
            primer_max_gc=req.primerMaxGC,
            max_tm_diff=req.maxTmDiff
        )
        return {"matches": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# --- Parameterized Dynamic Endpoints ---

@router.get("/{gene_id}/analyze")
def analyze_gene_sequence(gene_id: str):
    try:
        fasta_data = ncbi_service.get_fasta(gene_id)
        fasta_text = fasta_data.get("fasta", "")
        
        if '\\n' in fasta_text and '\n' not in fasta_text:
            lines = fasta_text.strip().split('\\n')
        else:
            lines = fasta_text.strip().split('\n')
        
        header = lines[0] if lines else f">{gene_id}"
        sequence = "".join(lines[1:]).replace(" ", "").replace("\r", "").replace("\\r", "").upper() if len(lines) > 1 else fasta_text.upper()
        sequence = re.sub(r'[^A-Z]', '', sequence)
        
        result = advanced_seq_service.analyze_sequence(sequence, gene_id, header)
        result["gene_name"] = fasta_data.get("gene_name", gene_id)
        result["organism"] = fasta_data.get("organism", "Manihot esculenta")
        result["chromosome"] = fasta_data.get("chromosome", "Unknown")
        result["accession"] = fasta_data.get("accession")
        result["chr_start"] = fasta_data.get("chr_start")
        result["chr_stop"] = fasta_data.get("chr_stop")
        result["fasta"] = fasta_text
        
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/{gene_id}/fasta")
def get_gene_fasta(gene_id: str):
    try:
        return ncbi_service.get_fasta(gene_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/{gene_id}/domains")
def get_domains(gene_id: str):
    domains = ncbi_service.get_protein_domains(gene_id)
    return {"domains": domains}

@router.get("/{gene_name}/literature")
def get_literature(gene_name: str):
    return ncbi_service.get_pubmed_literature(gene_name)

@router.get("/{gene_name}/network")
def get_network(gene_name: str):
    return ncbi_service.get_string_network(gene_name)

@router.get("/{gene_name}/expression")
def get_geo_expression(gene_name: str):
    return ncbi_service.get_geo_expression(gene_name)

@router.get("/{gene_id}")
def get_gene_details(gene_id: str):
    res = gene_cache.resolve_gene_id(gene_id)
    if res:
        if "ncbi_url" not in res:
            res["ncbi_url"] = f"https://www.ncbi.nlm.nih.gov/gene/{res.get('uid', gene_id)}"
        return res
    if str(gene_id).isdigit():
        summaries = ncbi_service._fetch_gene_summaries([gene_id])
        if summaries:
            return summaries[0]
    raise HTTPException(status_code=404, detail=f"Không tìm thấy thông tin gen cho '{gene_id}'")
