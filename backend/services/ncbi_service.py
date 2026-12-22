"""
ncbi_service.py - Core NCBI E-utilities Integration
Connects directly to NCBI databases (Gene, Nuccore) for real biological data.
No mock data. No fallbacks.
"""

import logging
import os
import re
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeoutError
from urllib.parse import quote

import pandas as pd
import requests

logger = logging.getLogger(__name__)


class ExternalSourceError(Exception):
    """An upstream biology data source (NCBI, UniProt, Ensembl) could not serve a request."""


class SequenceNotFoundError(LookupError):
    """No data source holds a sequence for the requested gene."""


# Failures expected when calling an upstream API: network/HTTP errors, invalid
# JSON/XML, or a payload that does not have the shape we parse.
_EXTERNAL_ERRORS = (
    ExternalSourceError,
    requests.RequestException,
    ET.ParseError,
    ValueError,
    KeyError,
    IndexError,
    TypeError,
    AttributeError,
)

# --- Configuration ---
NCBI_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
HEADERS = {"User-Agent": "CassavaHub/2.0 (admin@cassavahub.vn)"}
REQUEST_TIMEOUT = 15
EXTERNAL_SEARCH_SECONDS = 6
MISS_MEMORY_SECONDS = 600
_SEARCH_POOL = ThreadPoolExecutor(max_workers=12, thread_name_prefix="gene-search")
_MISSED_SEARCHES = {}

# Optional NCBI API key (env NCBI_API_KEY) for higher rate limits. Never hard-code it.
NCBI_API_KEY = os.getenv("NCBI_API_KEY", "").strip()
# NCBI allows 3 requests/sec without API key, 10/sec with key
RATE_LIMIT_DELAY = 0.11 if NCBI_API_KEY else 0.35


def _ncbi_params(extra: dict) -> dict:
    """Add API key to params if available."""
    params = dict(extra)
    if NCBI_API_KEY:
        params["api_key"] = NCBI_API_KEY
    return params


def _ncbi_get(url: str, params: dict, timeout: int = REQUEST_TIMEOUT, retry: bool = True):
    """
    Make a GET request to NCBI with retry logic.
    Retries once after 1 second if the first request fails.
    """
    full_params = _ncbi_params(params)
    try:
        res = requests.get(url, params=full_params, headers=HEADERS, timeout=timeout)
        res.raise_for_status()
        return res
    except requests.RequestException as error:
        if not retry:
            raise
        logger.warning("NCBI request failed, retrying in 1s: %s", error)
        time.sleep(1)
        try:
            res = requests.get(url, params=full_params, headers=HEADERS, timeout=timeout)
            res.raise_for_status()
            return res
        except requests.RequestException as retry_error:
            raise ExternalSourceError(f"NCBI request failed after retry: {retry_error}") from retry_error


# =============================================================================
# 1. SEARCH GENES
# =============================================================================
def search_genes(query: str, field: str = "all", limit: int = 50):
    """
    Search cassava genes from local database (36,299 genes) with fallback to NCBI/UniProt/Ensembl.
    """
    from services import gene_cache
    cache_key = f"v3:{query}_{field}_{limit}"
    cached_results = gene_cache.get_search_cache(cache_key)
    if cached_results:
        return cached_results

    # 1. NEW: Try to find matches in the local database first (36,299 genes)
    local_results = gene_cache.search_local_genes(query, field, limit=limit)
    if local_results:
        logger.info("Found %d local results for '%s' (field: %s)", len(local_results), query, field)
        gene_cache.set_search_cache(cache_key, local_results)
        return local_results

    # Upstream databases only know English names and identifiers.
    if not query.isascii() or _recently_missed(cache_key):
        return []

    # Ask all three at once and keep the best source that answers in time.
    sources = (
        ("NCBI", lambda: _ncbi_search_genes(query, limit)),
        ("UniProt", lambda: uniprot_search_genes(query)),
        ("Ensembl", lambda: ensembl_search_genes(query)),
    )
    deadline = time.monotonic() + EXTERNAL_SEARCH_SECONDS
    futures = [(name, _SEARCH_POOL.submit(call)) for name, call in sources]
    all_answered = True
    for name, future in futures:
        try:
            results = future.result(timeout=max(0, deadline - time.monotonic()))
        except _EXTERNAL_ERRORS + (FutureTimeoutError,) as error:
            logger.warning("%s search for %r failed: %s", name, query, error or type(error).__name__)
            all_answered = False
            continue
        if results:
            gene_cache.set_search_cache(cache_key, results)
            return results
    if all_answered:
        _MISSED_SEARCHES[cache_key] = time.monotonic()
    return []


def _recently_missed(cache_key: str) -> bool:
    missed_at = _MISSED_SEARCHES.get(cache_key)
    if missed_at is None:
        return False
    if time.monotonic() - missed_at > MISS_MEMORY_SECONDS:
        _MISSED_SEARCHES.pop(cache_key, None)
        return False
    return True


def _ncbi_search_genes(query: str, limit: int) -> list:
    params = {
        "db": "gene",
        "term": f'({query.strip()}) AND "Manihot esculenta"[Organism]',
        "retmode": "json",
        "retmax": limit,
    }
    res = _ncbi_get(f"{NCBI_BASE}/esearch.fcgi", params, timeout=5, retry=False)
    ids = res.json().get("esearchresult", {}).get("idlist", [])
    if not ids:
        return []
    time.sleep(RATE_LIMIT_DELAY)
    return _fetch_gene_summaries(ids)


def fetch_gene_summaries(ids: list) -> list:
    """Public entry point for fetching NCBI gene summaries by ID."""
    return _fetch_gene_summaries(ids)


def _fetch_gene_summaries(ids: list) -> list:
    """Fetch gene summary info from NCBI for a list of gene IDs."""
    from services import gene_cache
    results = []
    missing_ids = []

    for uid in ids:
        cached = gene_cache.get_gene_summary(uid)
        if cached:
            results.append(cached)
        else:
            missing_ids.append(uid)

    if not missing_ids:
        return results

    summary_url = f"{NCBI_BASE}/esummary.fcgi"
    params = {"db": "gene", "id": ",".join(missing_ids), "retmode": "json"}

    res = _ncbi_get(summary_url, params)
    sum_data = res.json()

    for uid in missing_ids:
        gene_info = sum_data.get("result", {}).get(uid, {})
        if not gene_info or "error" in gene_info:
            continue

        genomicinfo = gene_info.get("genomicinfo", [])
        chromosome = None
        if genomicinfo:
            chr_acc = genomicinfo[0].get("chraccver", "")
            chr_loc = genomicinfo[0].get("chrloc", "")
            chromosome = chr_loc if chr_loc else chr_acc

        gene_obj = {
            "uid": uid,
            "name": gene_info.get("name", "Unknown"),
            "description": gene_info.get("description", "No description available"),
            "organism": {
                "scientificname": gene_info.get("organism", {}).get("scientificname", "Unknown Organism"),
                "commonname": gene_info.get("organism", {}).get("commonname", ""),
                "taxid": gene_info.get("organism", {}).get("taxid", 0),
            },
            "summary": gene_info.get("summary", ""),
            "genomicinfo": genomicinfo,
            "chromosome": chromosome,
            "gene_type": gene_info.get("nomenclaturetype", gene_info.get("type", "")),
            "locus_tag": gene_info.get("maplocation", gene_info.get("name", "")),
            "source": "NCBI",
            "ncbi_url": f"https://www.ncbi.nlm.nih.gov/gene/{uid}",
        }
        gene_cache.set_gene_summary(uid, gene_obj)
        results.append(gene_obj)
        
    return results


# =============================================================================
# 2. GET FASTA SEQUENCE (Real data from NCBI Nuccore / UniProt / Local DB)
# =============================================================================
def get_fasta(gene_id: str):
    """
    Fetch the actual FASTA nucleotide sequence with intelligent ID mapping and 0ms caching.
    Supports: Numeric NCBI Gene ID, Locus tag (Manes.01G000100), Gene Symbol (RBCS, atpA), UniProt.
    """
    from services import gene_cache, sequence_store
    if not gene_id:
        raise ValueError("Gene ID is required")

    clean_id = str(gene_id).strip()

    # Real coding sequences imported from NCBI RefSeq
    resolved_gene = gene_cache.resolve_gene_id(clean_id)
    canonical_uid = str(resolved_gene["uid"]) if resolved_gene else clean_id
    stored = sequence_store.get_cds(canonical_uid)
    if stored:
        return stored

    # Check if already in cache directly
    cached_fasta = gene_cache.get_gene_fasta(clean_id)
    if cached_fasta:
        return cached_fasta

    if canonical_uid != clean_id:
        cached_canonical = gene_cache.get_gene_fasta(canonical_uid)
        if cached_canonical:
            gene_cache.set_gene_fasta(clean_id, cached_canonical)
            return cached_canonical

    gene_name = resolved_gene.get("name", clean_id) if resolved_gene else clean_id
    organism = resolved_gene.get("organism", "Manihot esculenta") if resolved_gene else "Manihot esculenta"
    if isinstance(organism, dict):
        organism = organism.get("scientificname", "Manihot esculenta")
    chromosome = resolved_gene.get("chromosome", "Unknown") if resolved_gene else "Unknown"

    # Step 1: Try NCBI Nuccore using canonical_uid (numeric)
    if str(canonical_uid).isdigit():
        try:
            summary_url = f"{NCBI_BASE}/esummary.fcgi"
            params = {"db": "gene", "id": canonical_uid, "retmode": "json"}
            res = _ncbi_get(summary_url, params, timeout=5, retry=False)
            if res.status_code == 200 and "application/json" in res.headers.get("Content-Type", ""):
                sum_data = res.json()
                gene_info = sum_data.get("result", {}).get(str(canonical_uid), {})
                if gene_info and "error" not in gene_info:
                    genomicinfo = gene_info.get("genomicinfo", [])
                    gene_name = gene_info.get("name", gene_name)
                    if genomicinfo:
                        loc = genomicinfo[0]
                        accver = loc.get("chraccver")
                        start = loc.get("chrstart", 0)
                        stop = loc.get("chrstop", 0)
                        if accver:
                            if start > stop:
                                start, stop = stop, start
                            seq_start = start + 1
                            seq_stop = stop + 1
                            max_length = 50000
                            if seq_stop - seq_start > max_length:
                                seq_stop = seq_start + max_length

                            time.sleep(RATE_LIMIT_DELAY)
                            fetch_url = f"{NCBI_BASE}/efetch.fcgi"
                            fetch_params = {
                                "db": "nuccore",
                                "id": accver,
                                "seq_start": seq_start,
                                "seq_stop": seq_stop,
                                "rettype": "fasta",
                                "retmode": "text",
                            }
                            res_fetch = _ncbi_get(fetch_url, fetch_params, timeout=8, retry=False)
                            fasta_text = res_fetch.text.strip()
                            if fasta_text and fasta_text.startswith(">"):
                                result = {
                                    "fasta": fasta_text,
                                    "gene_name": gene_name,
                                    "organism": organism,
                                    "chromosome": chromosome,
                                    "accession": accver,
                                    "chr_start": seq_start,
                                    "chr_stop": seq_stop,
                                    "sequence_length": seq_stop - seq_start + 1,
                                    "sequence_type": "genomic",
                                }
                                gene_cache.set_gene_fasta(clean_id, result)
                                if canonical_uid != clean_id:
                                    gene_cache.set_gene_fasta(canonical_uid, result)
                                return result
        except _EXTERNAL_ERRORS as error:
            logger.warning("NCBI Nuccore fetch for %s bypassed: %s", canonical_uid, error)

    # A numeric gene ID means nothing to UniProt or Ensembl.
    if canonical_uid.isdigit():
        raise SequenceNotFoundError(clean_id)

    # Step 2: Fallback to UniProt
    try:
        uni_res = uniprot_get_fasta(clean_id)
        if uni_res:
            gene_cache.set_gene_fasta(clean_id, uni_res)
            if canonical_uid != clean_id:
                gene_cache.set_gene_fasta(canonical_uid, uni_res)
            return uni_res
    except ExternalSourceError as error:
        logger.warning("UniProt FASTA fallback for %s failed: %s", clean_id, error)

    # Step 3: Fallback to Ensembl
    try:
        ens_res = ensembl_get_fasta(clean_id)
        if ens_res:
            gene_cache.set_gene_fasta(clean_id, ens_res)
            if canonical_uid != clean_id:
                gene_cache.set_gene_fasta(canonical_uid, ens_res)
            return ens_res
    except ExternalSourceError as error:
        logger.warning("Ensembl FASTA fallback for %s failed: %s", clean_id, error)

    raise SequenceNotFoundError(clean_id)


# =============================================================================
# 3. GET POPULAR GENES (Default Explore view - 36,299 local genes first)
# =============================================================================
def get_popular_genes(limit: int = 50, page: int = 1, retstart: int = 0, search: str = "", chromosome: str = ""):
    from services import gene_cache
    if retstart > 0 and page == 1:
        page = (retstart // limit) + 1 if limit > 0 else 1
    local_data = gene_cache.get_all_genes_paginated(page=page, limit=limit, search=search, chromosome=chromosome)
    if local_data and local_data.get("genes"):
        return local_data

    try:
        search_url = f"{NCBI_BASE}/esearch.fcgi"
        params = {
            "db": "gene",
            "term": '"Manihot esculenta"[Organism] AND alive[prop]',
            "retmode": "json",
            "retmax": limit,
            "retstart": retstart,
            "sort": "relevance",
        }

        res = _ncbi_get(search_url, params, timeout=5)
        data = res.json()
        ids = data.get("esearchresult", {}).get("idlist", [])
        total_count = int(data.get("esearchresult", {}).get("count", 0))

        if ids:
            time.sleep(RATE_LIMIT_DELAY)
            genes = _fetch_gene_summaries(ids)
            if genes:
                return {
                    "total": total_count, 
                    "page": page, 
                    "limit": limit, 
                    "total_pages": (total_count + limit - 1) // limit,
                    "genes": genes
                }
    except _EXTERNAL_ERRORS as error:
        logger.warning("NCBI get_popular_genes failed: %s", error)

    return {"total": 0, "page": 1, "limit": limit, "total_pages": 1, "genes": []}


# =============================================================================
# 4. DETECT GENE IDS IN DATAFRAME (File Upload)
# =============================================================================
def detect_gene_ids_in_dataframe(df: pd.DataFrame) -> list:
    """
    Scan a DataFrame to detect valid Gene IDs.
    
    Supports detection of:
    - NCBI numeric Gene IDs (pure integers like 110611095)
    - Cassava gene IDs (Manes.01G000100)
    - Arabidopsis gene IDs (AT1G01010)
    - Rice gene IDs (Os01g0112300, LOC_Os01g01010)
    - Generic locus tags
    
    Returns:
        List of unique detected Gene ID strings
    """
    # Patterns for known gene ID formats
    patterns = [
        re.compile(r'\b(Manes\.\d+G\d+)\b', re.IGNORECASE),           # Cassava
        re.compile(r'\b(AT[1-5CM]G\d{5})\b', re.IGNORECASE),           # Arabidopsis
        re.compile(r'\b(Os\d{2}g\d{5,7})\b', re.IGNORECASE),          # Rice (RAP)
        re.compile(r'\b(LOC_Os\d{2}g\d{5})\b', re.IGNORECASE),        # Rice (MSU)
        re.compile(r'\b(LOC\d{9,12})\b'),                               # NCBI LOC IDs
        re.compile(r'\b(GRMZM\d+G\d+)\b', re.IGNORECASE),             # Maize
        re.compile(r'\b(Solyc\d{2}g\d+)\b', re.IGNORECASE),           # Tomato
    ]

    detected_ids = set()

    for col in df.columns:
        # Sample first 200 rows for performance
        sample = df[col].dropna().astype(str).head(200).tolist()
        for val in sample:
            # Check known patterns
            for pattern in patterns:
                matches = pattern.findall(val)
                detected_ids.update(matches)

            # Check for pure NCBI numeric IDs (integers > 1000, likely gene IDs)
            val_stripped = val.strip()
            if val_stripped.isdigit() and len(val_stripped) >= 4:
                detected_ids.add(val_stripped)

    return sorted(list(detected_ids))


# =============================================================================
# 5. BATCH GENE SUMMARY (for File Upload results)
# =============================================================================
def batch_gene_summary(gene_ids: list, max_batch: int = 50) -> list:
    """
    Fetch NCBI gene summaries for a batch of Gene IDs.
    
    For non-numeric IDs (e.g. Manes.01G000100), first searches NCBI to resolve
    them to numeric Gene IDs, then fetches summaries.
    
    Args:
        gene_ids: List of Gene ID strings
        max_batch: Maximum number of IDs to process (to avoid NCBI rate limits)
    
    Returns:
        List of gene info dicts from NCBI
    """
    # Separate numeric IDs (direct NCBI) from symbolic IDs (need search)
    numeric_ids = []
    symbolic_ids = []

    for gid in gene_ids[:max_batch]:
        if gid.strip().isdigit():
            numeric_ids.append(gid.strip())
        else:
            symbolic_ids.append(gid)

    # Resolve symbolic IDs to numeric via esearch
    for sym_id in symbolic_ids[:20]:  # Limit to 20 symbolic searches
        try:
            search_url = f"{NCBI_BASE}/esearch.fcgi"
            params = {"db": "gene", "term": sym_id, "retmode": "json", "retmax": 1}
            time.sleep(RATE_LIMIT_DELAY)
            res = _ncbi_get(search_url, params, retry=False)
            data = res.json()
            found_ids = data.get("esearchresult", {}).get("idlist", [])
            if found_ids:
                numeric_ids.append(found_ids[0])
        except _EXTERNAL_ERRORS as error:
            logger.debug("NCBI ID lookup for %s failed: %s", sym_id, error)
            continue

    try:
        # Batch fetch summaries (NCBI supports up to 200 IDs in one call)
        if numeric_ids:
            time.sleep(RATE_LIMIT_DELAY)
            return _fetch_gene_summaries(numeric_ids)
    except _EXTERNAL_ERRORS as error:
        logger.warning("NCBI batch fetch failed, falling back to UniProt/Ensembl: %s", error)
    
    # Fallback to UniProt/Ensembl for the original IDs if NCBI completely fails
    fallback_results = []
    for gid in gene_ids[:max_batch]:
        try:
            uni_res = uniprot_search_genes(gid)
            if uni_res:
                fallback_results.extend(uni_res)
                continue
            
            ens_res = ensembl_search_genes(gid)
            if ens_res:
                fallback_results.extend(ens_res)
        except _EXTERNAL_ERRORS as error:
            logger.warning("UniProt/Ensembl fallback for %s failed: %s", gid, error)
            continue
            
    return fallback_results

# =============================================================================
# 6. LITERATURE (PubMed)
# =============================================================================
def get_pubmed_literature(gene_name: str) -> list:
    """Fetch recent scientific papers about this gene in Cassava from PubMed."""
    from services import gene_cache
    cached = gene_cache.get_external_cache('gene_literature_cache', 'query', gene_name)
    if cached is not None:
        return cached
        
    url = f"{NCBI_BASE}/esearch.fcgi"
    term = f'({gene_name}) AND "Manihot esculenta"[Organism]'
    params = {"db": "pubmed", "term": term, "retmode": "json", "retmax": 10}
    time.sleep(RATE_LIMIT_DELAY)
    try:
        res = _ncbi_get(url, params)
        pmids = res.json().get("esearchresult", {}).get("idlist", [])
        
        if not pmids:
            return []
            
        sum_url = f"{NCBI_BASE}/esummary.fcgi"
        sum_params = {"db": "pubmed", "id": ",".join(pmids), "retmode": "json"}
        time.sleep(RATE_LIMIT_DELAY)
        sum_res = _ncbi_get(sum_url, sum_params)
        data = sum_res.json().get("result", {})
        
        papers = []
        for pmid in pmids:
            if pmid in data:
                p_data = data[pmid]
                papers.append({
                    "pmid": pmid,
                    "title": p_data.get("title", ""),
                    "authors": [a.get("name", "") for a in p_data.get("authors", [])],
                    "journal": p_data.get("fulljournalname", ""),
                    "pubdate": p_data.get("pubdate", ""),
                    "doi": p_data.get("elocationid", "").replace("doi: ", "")
                })
        
        gene_cache.set_external_cache('gene_literature_cache', 'query', gene_name, papers)
        return papers
    except _EXTERNAL_ERRORS as error:
        logger.warning("PubMed lookup failed: %s", error)
        raise ExternalSourceError("PubMed lookup failed") from error

# =============================================================================
# 7. FUNCTIONAL NETWORK (STRING DB)
# =============================================================================
def get_string_network(gene_name: str) -> list:
    """Fetch interacting proteins from STRING database for Cassava (species 3983)."""
    from services import gene_cache
    cached = gene_cache.get_external_cache('gene_network_cache', 'query', gene_name)
    if cached is not None:
        return cached
        
    url = "https://string-db.org/api/json/network"
    params = {"identifiers": gene_name, "species": 3983}
    try:
        res = requests.get(url, params=params, timeout=10)
        if res.status_code == 404:  # STRING does not know this gene
            return []
        res.raise_for_status()
        data = res.json()
        
        interactions = []
        for item in data[:15]:
            interactions.append({
                "protein_a": item.get("preferredName_A"),
                "protein_b": item.get("preferredName_B"),
                "score": item.get("score")
            })
            
        gene_cache.set_external_cache('gene_network_cache', 'query', gene_name, interactions)
        return interactions
    except _EXTERNAL_ERRORS as error:
        logger.warning("STRING API lookup failed: %s", error)
        raise ExternalSourceError("STRING lookup failed") from error

# =============================================================================
# 8. GENE EXPRESSION (NCBI GEO)
# =============================================================================
def get_geo_expression(gene_name: str) -> list:
    """Fetch related Gene Expression Omnibus (GEO) datasets from NCBI."""
    from services import gene_cache
    cached = gene_cache.get_external_cache('gene_expression_cache', 'query', gene_name)
    if cached is not None:
        return cached
        
    url = f"{NCBI_BASE}/esearch.fcgi"
    term = f'({gene_name}) AND "Manihot esculenta"[Organism]'
    params = {"db": "gds", "term": term, "retmode": "json", "retmax": 5}
    time.sleep(RATE_LIMIT_DELAY)
    try:
        res = _ncbi_get(url, params)
        gds_ids = res.json().get("esearchresult", {}).get("idlist", [])
        
        if not gds_ids:
            return []
            
        sum_url = f"{NCBI_BASE}/esummary.fcgi"
        sum_params = {"db": "gds", "id": ",".join(gds_ids), "retmode": "json"}
        time.sleep(RATE_LIMIT_DELAY)
        sum_res = _ncbi_get(sum_url, sum_params)
        data = sum_res.json().get("result", {})
        
        datasets = []
        for gds_id in gds_ids:
            if gds_id in data:
                d = data[gds_id]
                datasets.append({
                    "id": gds_id,
                    "accession": d.get("accession", ""),
                    "title": d.get("title", ""),
                    "summary": d.get("summary", ""),
                    "ptechtype": d.get("ptechtype", ""),
                    "url": f"https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc={d.get('accession', '')}"
                })
                
        gene_cache.set_external_cache('gene_expression_cache', 'query', gene_name, datasets)
        return datasets
    except _EXTERNAL_ERRORS as error:
        logger.warning("GEO lookup failed: %s", error)
        raise ExternalSourceError("GEO lookup failed") from error


# =============================================================================
# 9. FALLBACK: UNIPROT & ENSEMBL
# =============================================================================
def uniprot_search_genes(query: str) -> list:
    url = f"https://rest.uniprot.org/uniprotkb/search?query=organism_id:3983+AND+{quote(query)}&format=json&size=20"
    try:
        res = requests.get(url, timeout=10)
        res.raise_for_status()
        data = res.json()
        results = []
        for item in data.get('results', []):
            uid = item.get('primaryAccession')
            protein_name = item.get('proteinDescription', {}).get('recommendedName', {}).get('fullName', {}).get('value', '')
            if not protein_name:
                protein_name = item.get('proteinDescription', {}).get('submissionNames', [{}])[0].get('fullName', {}).get('value', 'Unknown Protein')
            genes = item.get('genes', [])
            gene_name = genes[0].get('geneName', {}).get('value', uid) if genes else uid
            sci_name = item.get('organism', {}).get('scientificName', 'Manihot esculenta')
            tax_id = item.get('organism', {}).get('taxonId', 3983)
            summary = ''
            for c in item.get('comments', []):
                if c.get('commentType') == 'FUNCTION':
                    texts = c.get('texts', [])
                    if texts:
                        summary = texts[0].get('value', summary)
                        break
            results.append({
                'uid': uid,
                'name': gene_name,
                'description': protein_name,
                'organism': { 'scientificname': sci_name, 'taxid': tax_id },
                'summary': summary,
                'genomicinfo': [],
                'chromosome': None,
                'gene_type': 'protein_coding',
                'locus_tag': gene_name,
                'source': 'UniProt',
                'ncbi_url': f'https://www.uniprot.org/uniprotkb/{uid}/entry'
            })
        return results
    except _EXTERNAL_ERRORS as error:
        logger.warning("UniProt search failed: %s", error)
        return []

def ensembl_search_genes(query: str) -> list:
    # 1. Thử tìm kiếm theo ID trực tiếp trước
    url_id = f"https://rest.ensembl.org/lookup/id/{quote(query, safe='')}?content-type=application/json"
    try:
        res = requests.get(url_id, timeout=10)
        if res.status_code == 200 and 'error' not in res.json():
            data = res.json()
            # Đảm bảo là Manihot esculenta
            if data.get('species') != 'manihot_esculenta':
                return []
            return [{
                'uid': data.get('id', query),
                'name': data.get('display_name', query),
                'description': data.get('description', 'Unknown from Ensembl'),
                'organism': { 'scientificname': 'Manihot esculenta', 'taxid': 3983 },
                'summary': data.get('description', ''),
                'genomicinfo': [],
                'chromosome': data.get('seq_region_name'),
                'gene_type': data.get('biotype', ''),
                'locus_tag': query,
                'source': 'Ensembl',
                'ncbi_url': f'https://plants.ensembl.org/Manihot_esculenta/Gene/Summary?g={data.get("id", query)}'
            }]
    except _EXTERNAL_ERRORS as error:
        logger.warning("Ensembl ID search failed: %s", error)

    # 2. Nếu tìm theo ID không ra, tìm kiếm theo Tên (Symbol) trên loài Sắn
    url_sym = f"https://rest.ensembl.org/xrefs/symbol/manihot_esculenta/{quote(query, safe='')}?content-type=application/json"
    try:
        res = requests.get(url_sym, timeout=10)
        if res.status_code == 200:
            data = res.json()
            results = []
            for item in data[:5]: # Lấy 5 kết quả đầu tiên
                gid = item.get('id', query)
                results.append({
                    'uid': gid,
                    'name': item.get('display_name', query),
                    'description': item.get('description', 'Ensembl Plants match'),
                    'organism': { 'scientificname': 'Manihot esculenta', 'taxid': 3983 },
                    'summary': item.get('description', ''),
                    'genomicinfo': [],
                    'chromosome': None,
                    'gene_type': item.get('biotype', ''),
                    'locus_tag': query,
                    'source': 'Ensembl',
                    'ncbi_url': f'https://plants.ensembl.org/Manihot_esculenta/Gene/Summary?g={gid}'
                })
            return results
    except _EXTERNAL_ERRORS as error:
        logger.warning("Ensembl symbol search failed: %s", error)

    return []

def uniprot_get_fasta(uid: str):
    url = f"https://rest.uniprot.org/uniprotkb/{quote(uid, safe='')}.fasta"
    try:
        res = requests.get(url, timeout=10)
        res.raise_for_status()
        fasta_text = res.text.strip()
        lines = fasta_text.split('\n')
        seq = ''.join(lines[1:])
        return {
            'fasta': fasta_text,
            'gene_name': uid,
            'organism': 'Manihot esculenta',
            'accession': uid,
            'chr_start': 0,
            'chr_stop': len(seq),
            'sequence_length': len(seq)
        }
    except requests.RequestException as error:
        raise ExternalSourceError(f"Fallback UniProt FASTA failed: {error}") from error

def ensembl_get_fasta(uid: str):
    """Fallback FASTA fetch using Ensembl REST API."""
    url = f"https://rest.ensembl.org/sequence/id/{quote(uid, safe='')}?content-type=text/x-fasta"
    try:
        res = requests.get(url, timeout=10)
        res.raise_for_status()
        fasta_text = res.text.strip()
        lines = fasta_text.split('\n')
        seq = ''.join(lines[1:])
        return {
            'fasta': fasta_text,
            'gene_name': uid,
            'organism': 'Manihot esculenta',
            'accession': uid,
            'chr_start': 0,
            'chr_stop': len(seq),
            'sequence_length': len(seq)
        }
    except requests.RequestException as error:
        raise ExternalSourceError(
            f"All fallback FASTA sources failed (NCBI -> UniProt -> Ensembl). Last error: {error}"
        ) from error

# =============================================================================
# 8. PROTEIN DOMAINS
# =============================================================================
def get_protein_domains(gene_id: str) -> list:
    """Fetch functional domains (Pfam, CDD) for a Gene ID via Protein Feature Table."""
    from services import gene_cache
    cached = gene_cache.get_external_cache('gene_domains_cache', 'uid', gene_id)
    if cached is not None:
        return cached
        
    try:
        # 1. ELink: Gene -> Protein (Using XML to avoid NCBI JSON parsing bugs)
        link_url = f"{NCBI_BASE}/elink.fcgi"
        link_params = {"dbfrom": "gene", "db": "protein", "id": gene_id, "retmode": "xml"}
        time.sleep(RATE_LIMIT_DELAY)
        res = _ncbi_get(link_url, link_params)
        
        root = ET.fromstring(res.text)
        protein_ids = []
        for linkset in root.findall('.//LinkSetDb'):
            if linkset.find('DbTo') is not None and linkset.find('DbTo').text == 'protein':
                for link in linkset.findall('.//Link/Id'):
                    if link.text:
                        protein_ids.append(link.text)
                        
        if not protein_ids:
            return []
            
        # Try fetching up to 5 protein isoforms at once to maximize chance of finding domains
        prot_ids_str = ",".join(protein_ids[:5])
        
        # 2. EFetch: Protein -> Feature Table
        fetch_url = f"{NCBI_BASE}/efetch.fcgi"
        fetch_params = {"db": "protein", "id": prot_ids_str, "rettype": "ft", "retmode": "text"}
        time.sleep(RATE_LIMIT_DELAY)
        f_res = _ncbi_get(fetch_url, fetch_params)
        ft_text = f_res.text
        
        domains = []
        current_region = None
        for line in ft_text.split("\n"):
            parts = line.split("\t")
            if len(parts) >= 3 and parts[2] == "Region":
                current_region = {"start": parts[0], "end": parts[1], "name": "Unknown", "description": ""}
                domains.append(current_region)
            elif current_region and len(parts) >= 5:
                qualifier = parts[3]
                value = parts[4]
                if qualifier in ("region_name", "region"):
                    current_region["name"] = value
                elif qualifier == "note":
                    current_region["description"] = value
                    
        # Filter valid domains and deduplicate by name and start position
        valid_domains = []
        seen = set()
        for d in domains:
            if d["name"] != "Unknown":
                key = f'{d["name"]}_{d["start"]}_{d["end"]}'
                if key not in seen:
                    seen.add(key)
                    valid_domains.append(d)
                    
        gene_cache.set_external_cache('gene_domains_cache', 'uid', gene_id, valid_domains)
        return valid_domains
    except _EXTERNAL_ERRORS as error:
        logger.warning("Protein domain lookup for %s failed: %s", gene_id, error)
        raise ExternalSourceError("Protein domain lookup failed") from error
