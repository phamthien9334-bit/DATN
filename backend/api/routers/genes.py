from fastapi import APIRouter, HTTPException, Query, Request, UploadFile, File
from pydantic import BaseModel, Field, model_validator
from typing import Optional, List
import asyncio
import io
import logging
import re
import sqlite3
import zipfile

import pandas as pd

from services import gene_cache
from services import ncbi_service
from services import advanced_seq_service
from services import advanced_tools
from services import primer_designer
from services import blast_service
from services import expression_store
from services import annotation_store
from core.rate_limit import RateLimit, client_ip
logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/genes", tags=["Genes"])

_UNIPROT_ACCESSION = re.compile(
    r"^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$", re.IGNORECASE
)

# Errors that mean "the data source is unavailable", where list endpoints
# degrade to an empty result instead of failing the page.
_DATA_SOURCE_ERRORS = (sqlite3.Error, ncbi_service.ExternalSourceError)

# Errors pandas/openpyxl raise for files that are not valid CSV/Excel.
_SPREADSHEET_ERRORS = (ValueError, KeyError, ImportError, zipfile.BadZipFile)

# Compute-heavy tools are open to everyone, so each visitor gets a share.
_tool_runs = RateLimit(limit=20, seconds=60, name="tools")

MAX_SEQUENCE_CHARS = 500_000
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
# Primer design checks every start position and length, so its cost grows with
# both. These bounds keep one request to well under a minute.
MAX_PRIMER_TEMPLATE = 20_000
MAX_PRIMER_LENGTH_SPAN = 12


def _limit_tools(request: Request) -> None:
    _tool_runs.use(client_ip(request))


# --- Models ---
class SequenceAnalyzeRequest(BaseModel):
    sequence: str = Field(..., min_length=1, max_length=MAX_SEQUENCE_CHARS)
    gene_id: Optional[str] = Field("Custom", max_length=200)
    header: Optional[str] = Field("Custom Sequence", max_length=1000)

class BlastRequest(BaseModel):
    sequence: str = Field(..., max_length=MAX_SEQUENCE_CHARS)
    chromosome: Optional[str] = None
    max_hits: Optional[int] = Field(50, ge=1, le=500)
    e_value_cutoff: Optional[float] = 10.0
    word_size: Optional[int] = 11

MAX_BATCH_IDS = 200

class BatchLookupRequest(BaseModel):
    queries: List[str] = Field(..., min_length=1, max_length=MAX_BATCH_IDS)

class PrimerSpecificityRequest(BaseModel):
    forwardPrimer: str = Field(..., max_length=100)
    reversePrimer: str = Field(..., max_length=100)
    targetGeneId: Optional[str] = Field(None, max_length=200)
    minAmpliconSize: Optional[int] = 50
    maxAmpliconSize: Optional[int] = 3000
    maxMismatch: Optional[int] = 3

class PrimerDesignRequest(BaseModel):
    sequence: str = Field(..., max_length=MAX_SEQUENCE_CHARS)
    productMinSize: int = Field(..., ge=40, le=5000)
    productMaxSize: int = Field(..., ge=40, le=5000)
    primerMinSize: int = Field(..., ge=12, le=40)
    primerMaxSize: int = Field(..., ge=12, le=40)
    primerOptSize: int = Field(..., ge=12, le=40)
    primerMinTm: float = Field(..., ge=30, le=90)
    primerMaxTm: float = Field(..., ge=30, le=90)
    primerOptTm: float = Field(..., ge=30, le=90)
    primerMinGC: float = Field(..., ge=0, le=100)
    primerMaxGC: float = Field(..., ge=0, le=100)
    maxTmDiff: float = Field(..., ge=0, le=20)

    @model_validator(mode="after")
    def _ranges_make_sense(self):
        if self.productMinSize > self.productMaxSize:
            raise ValueError("productMinSize must not exceed productMaxSize")
        if self.primerMinSize > self.primerMaxSize:
            raise ValueError("primerMinSize must not exceed primerMaxSize")
        if self.primerMaxSize - self.primerMinSize > MAX_PRIMER_LENGTH_SPAN:
            raise ValueError(f"primer length range must span at most {MAX_PRIMER_LENGTH_SPAN} bases")
        if self.primerMinTm > self.primerMaxTm or self.primerMinGC > self.primerMaxGC:
            raise ValueError("minimum must not exceed maximum")
        return self


# --- Helper for file processing ---
async def _process_uploaded_gene_file(file: UploadFile):
    if not (file.filename or "").lower().endswith(('.csv', '.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ định dạng CSV hoặc Excel (.xlsx, .xls)")

    contents = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File quá lớn. Dung lượng tối đa là 5 MB.")
    try:
        if file.filename.lower().endswith('.csv'):
            df = await asyncio.to_thread(pd.read_csv, io.BytesIO(contents))
        else:
            df = await asyncio.to_thread(pd.read_excel, io.BytesIO(contents))
    except _SPREADSHEET_ERRORS as error:
        logger.info("Rejected unreadable upload %s: %s", file.filename, error)
        raise HTTPException(status_code=400, detail="Không đọc được file. Hãy kiểm tra lại định dạng CSV hoặc Excel.") from error

    total_rows = len(df)
    columns = df.columns.tolist()
    missing_values = int(df.isnull().sum().sum())

    detected_gene_ids = await asyncio.to_thread(ncbi_service.detect_gene_ids_in_dataframe, df)
    ncbi_genes = []
    if detected_gene_ids:
        ncbi_genes = await asyncio.to_thread(ncbi_service.batch_gene_summary, detected_gene_ids)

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


def _fasta_or_404(gene_id: str) -> dict:
    try:
        return ncbi_service.get_fasta(gene_id)
    except ncbi_service.SequenceNotFoundError as error:
        raise HTTPException(status_code=404, detail=f"Chưa có trình tự cho gen '{gene_id}'.") from error


def _external(lookup, name: str):
    """Report an unreachable source as an error, so it is not mistaken for "no data"."""
    try:
        return lookup(name)
    except ncbi_service.ExternalSourceError as error:
        raise HTTPException(status_code=502, detail="Nguồn dữ liệu bên ngoài đang lỗi. Vui lòng thử lại sau.") from error


# --- Static GET routes (Must come before /{param} to prevent route shadowing) ---

@router.get("/chromosomes")
def get_chromosomes():
    try:
        return gene_cache.get_chromosomes_list()
    except _DATA_SOURCE_ERRORS:
        logger.exception("Loading chromosome list failed")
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
    except _DATA_SOURCE_ERRORS as e:
        logger.exception("Gene search for %r failed", q)
        raise HTTPException(status_code=503, detail="Tra cứu gen đang tạm gián đoạn, vui lòng thử lại.") from e

@router.get("/suggest")
def suggest_genes(q: str = Query(..., max_length=100), limit: int = Query(8, ge=1, le=20)):
    """Type-ahead suggestions for the search box. Local data only, so it answers at once."""
    try:
        loci = annotation_store.suggest_loci(q, limit)
        genes = [] if loci and len(loci) >= limit else gene_cache.suggest_genes(q, limit - len(loci))
    except _DATA_SOURCE_ERRORS:
        logger.exception("Suggestions for %r failed", q)
        return {"suggestions": []}
    suggestions = [
        {"kind": "locus", "value": l["gene_id"], "label": l["gene_id"], "detail": l["description"] or "", "uid": l["ncbi_uid"]}
        for l in loci
    ] + [
        {"kind": "gene", "value": g.get("name") or g["uid"], "label": g.get("name") or g["uid"],
         "detail": g.get("description") or "", "uid": g["uid"], "chromosome": g.get("chromosome")}
        for g in genes
    ]
    return {"suggestions": suggestions}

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
    except _DATA_SOURCE_ERRORS:
        logger.exception("Listing genes failed")
        return {
            "total": 0,
            "page": page,
            "limit": limit,
            "total_pages": 1,
            "chromosome": chromosome or "all",
            "genes": [],
            "error": "unavailable",
        }

@router.get("/stats")
def get_gene_stats():
    try:
        return advanced_tools.get_database_stats()
    except sqlite3.Error:
        logger.exception("Loading database stats failed")
        return {
            "total_searches_cached": 0,
            "total_genes_indexed": 0,
            "total_fastas_downloaded": 0,
            "error": "unavailable",
        }


# --- POST Endpoints ---

@router.post("/analyze-file")
async def analyze_gene_file(request: Request, file: UploadFile = File(...)):
    _limit_tools(request)
    return await _process_uploaded_gene_file(file)

@router.post("/analyze-sequence")
def analyze_custom_sequence(req: SequenceAnalyzeRequest, request: Request):
    _limit_tools(request)
    return advanced_seq_service.analyze_sequence(
        req.sequence,
        req.gene_id or "Custom",
        req.header or "Custom Sequence"
    )

@router.post("/blast")
def blast_search(req: BlastRequest, request: Request):
    _limit_tools(request)
    return blast_service.run_nucleotide_blast(
        query_sequence=req.sequence,
        chromosome_filter=req.chromosome,
        max_hits=req.max_hits or 50,
        e_value_cutoff=req.e_value_cutoff or 10.0,
        word_size=req.word_size or 11
    )

@router.post("/batch-lookup")
def batch_lookup(req: BatchLookupRequest, request: Request):
    """Resolve many gene identifiers at once: NCBI Gene ID, symbol, locus tag or LOC ID."""
    _limit_tools(request)
    seen = set()
    rows = []
    for raw in req.queries:
        query = raw.strip()[:200]
        if not query or query.lower() in seen:
            continue
        seen.add(query.lower())
        try:
            gene = gene_cache.resolve_gene_id(query)
            has_expression = expression_store.get_expression(query) is not None
        except _DATA_SOURCE_ERRORS:
            logger.exception("Batch lookup of %r failed", query)
            raise HTTPException(status_code=503, detail="Tra cứu gen đang tạm gián đoạn, vui lòng thử lại.")
        if gene is None:
            rows.append({"query": query, "found": False, "has_expression": has_expression})
            continue
        rows.append({
            "query": query,
            "found": True,
            "uid": gene.get("uid"),
            "name": gene.get("name"),
            "locus_tag": gene.get("locus_tag"),
            "chromosome": gene.get("chromosome"),
            "description": gene.get("description"),
            "has_expression": has_expression,
            "ncbi_url": f"https://www.ncbi.nlm.nih.gov/gene/{gene.get('uid', '')}",
        })
    return {"total": len(rows), "found": sum(1 for r in rows if r["found"]), "rows": rows}

@router.post("/primer-specificity")
def check_primer_specificity(req: PrimerSpecificityRequest, request: Request):
    _limit_tools(request)
    return blast_service.check_primer_pair_specificity(
        forward_primer=req.forwardPrimer,
        reverse_primer=req.reversePrimer,
        target_gene_id=req.targetGeneId,
        min_amplicon_size=req.minAmpliconSize or 50,
        max_amplicon_size=req.maxAmpliconSize or 3000,
        max_primer_mismatch=3 if req.maxMismatch is None else req.maxMismatch
    )

@router.post("/primer-design")
def primer_design(req: PrimerDesignRequest, request: Request):
    template_length = len(re.sub(r"[^ATCG]", "", req.sequence.upper()))
    if template_length > MAX_PRIMER_TEMPLATE:
        raise HTTPException(
            status_code=413,
            detail=f"Trình tự khuôn dài quá {MAX_PRIMER_TEMPLATE:,} nucleotide. Hãy chọn vùng ngắn hơn.".replace(",", "."),
        )
    _limit_tools(request)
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


# --- Parameterized Dynamic Endpoints ---

@router.get("/{gene_id}/report")
def get_gene_report(gene_id: str):
    """Everything known about one gene in a single record: summary, annotation, expression."""
    try:
        summary = gene_cache.resolve_gene_id(gene_id)
    except _DATA_SOURCE_ERRORS:
        logger.exception("Resolving %r for the gene report failed", gene_id)
        raise HTTPException(status_code=503, detail="Tra cứu gen đang tạm gián đoạn, vui lòng thử lại.")
    key = annotation_store.find_key(gene_id, (summary or {}).get("uid", ""))
    annotation = annotation_store.get_report(key) if key else None
    if summary is None and annotation is None and _UNIPROT_ACCESSION.match(gene_id.strip()):
        # Search falls back to UniProt for IDs the local data lacks, so the report must accept them too.
        accession = gene_id.strip().upper()
        summary = next((hit for hit in ncbi_service.uniprot_search_genes(accession) if hit.get("uid") == accession), None)
    if summary is None and annotation is None:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy thông tin gen cho '{gene_id}'")
    if summary is None and annotation["ncbi_uid"]:
        summary = gene_cache.resolve_gene_id(annotation["ncbi_uid"])
    expression_id = annotation["gene_id"] if annotation else gene_id
    return {
        "query": gene_id,
        "summary": summary,
        "annotation": annotation,
        "annotation_available": annotation_store.is_available(),
        "expression": expression_store.get_expression(expression_id),
    }

@router.get("/{gene_id}/analyze")
def analyze_gene_sequence(gene_id: str):
    fasta_data = _fasta_or_404(gene_id)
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
    for key in ("sequence_type", "source", "strand", "chromosome_length"):
        result[key] = fasta_data.get(key)
    
    return result

@router.get("/{gene_id}/fasta")
def get_gene_fasta(gene_id: str):
    return _fasta_or_404(gene_id)

@router.get("/{gene_id}/domains")
def get_domains(gene_id: str):
    return {"domains": _external(ncbi_service.get_protein_domains, gene_id)}

@router.get("/{gene_name}/literature")
def get_literature(gene_name: str):
    return _external(ncbi_service.get_pubmed_literature, gene_name)

@router.get("/{gene_name}/network")
def get_network(gene_name: str):
    return _external(ncbi_service.get_string_network, gene_name)

@router.get("/{gene_name}/expression")
def get_geo_expression(gene_name: str):
    return _external(ncbi_service.get_geo_expression, gene_name)

@router.get("/{gene_id}")
def get_gene_details(gene_id: str):
    res = gene_cache.resolve_gene_id(gene_id)
    if res:
        if "ncbi_url" not in res:
            res["ncbi_url"] = f"https://www.ncbi.nlm.nih.gov/gene/{res.get('uid', gene_id)}"
        return res
    if str(gene_id).isdigit():
        summaries = _external(ncbi_service.fetch_gene_summaries, [gene_id])
        if summaries:
            return summaries[0]
    raise HTTPException(status_code=404, detail=f"Không tìm thấy thông tin gen cho '{gene_id}'")
