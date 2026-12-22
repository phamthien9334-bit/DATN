import sqlite3
import os
import json
import logging
import time
import re

from services import sequence_store

logger = logging.getLogger(__name__)

DB_PATH = os.getenv('GENE_DB_PATH', '').strip() or os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'gene_cache.db'
)

# High-Performance In-Memory RAM Caches (<1ms response)
_MEM_SEARCH_CACHE = {}
_MEM_SUMMARY_CACHE = {}
_MEM_FASTA_CACHE = {}
_MEM_EXTERNAL_CACHE = {}
_MEM_ALL_GENES_CACHE = None
_MEM_ALL_GENES_TIMESTAMP = 0

# Optional Redis Client for distributed production setup
REDIS_URL = os.getenv("REDIS_URL")
redis_client = None
_REDIS_ERRORS = (ValueError, TypeError)
if REDIS_URL:
    try:
        import redis  # type: ignore
        redis_client = redis.from_url(REDIS_URL, decode_responses=True)
        _REDIS_ERRORS = (redis.RedisError, ValueError, TypeError)
    except (ImportError, ValueError) as error:
        logger.warning("Redis disabled, falling back to SQLite cache: %s", error)
        redis_client = None

# Raised when a cached JSON payload is malformed or not the expected shape.
_CACHE_DECODE_ERRORS = (ValueError, TypeError, AttributeError)

# Names used in the literature that the NCBI records do not carry.
GENE_ALIASES = {
    "megbss1": "110609003",
    "gbss1": "110609003",
    "mecmd2": "110628780",
    "cmd2": "110628780",
    "mepold1": "110628780",
}
ALIAS_NOTES = {
    "110609003": "Còn gọi là MeGBSS1: enzyme tổng hợp amylose trong tinh bột củ sắn.",
    "110628780": (
        "Còn gọi là MePOLD1. Đây là gen ứng viên của locus kháng bệnh khảm lá CMD2 "
        "(Lim và cs., 2022, Nature Communications)."
    ),
}
_VIETNAMESE = re.compile("[\u00c0-\u1ef9]")


def original_description(text: str) -> str:
    """Return the English name from a 'half-translated name (original name)' description."""
    text = (text or "").strip()
    if not text.endswith(")"):
        return text
    depth = 0
    for position in range(len(text) - 1, -1, -1):
        depth += {")": 1, "(": -1}.get(text[position], 0)
        if depth == 0:
            if _VIETNAMESE.search(text[:position]):
                return text[position + 1:-1].strip()
            break
    return text


def present_gene(gene: dict) -> dict:
    """Bring a stored record into the shape the API promises."""
    uid = str(gene.get("uid", ""))
    gene.setdefault("ncbi_url", f"https://www.ncbi.nlm.nih.gov/gene/{uid}")
    if isinstance(gene.get("organism"), str):
        gene["organism"] = {"scientificname": gene["organism"], "taxid": 3983}
    gene["description"] = original_description(gene.get("description"))
    if uid in ALIAS_NOTES:
        gene["summary"] = gene.get("summary") or ALIAS_NOTES[uid]
    return gene


def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS search_cache (
            query TEXT PRIMARY KEY,
            results_json TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS gene_summary_cache (
            uid TEXT PRIMARY KEY,
            name TEXT,
            description TEXT,
            chromosome TEXT,
            locus_tag TEXT,
            data_json TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    # Check and migrate columns if table existed with older schema
    cursor.execute('PRAGMA table_info(gene_summary_cache)')
    cols = [r[1] for r in cursor.fetchall()]
    for col in ['name', 'description', 'chromosome', 'locus_tag']:
        if col not in cols:
            cursor.execute(f'ALTER TABLE gene_summary_cache ADD COLUMN {col} TEXT')

    # Backfill locus_tag from data_json if column is empty
    try:
        cursor.execute("SELECT COUNT(*) FROM gene_summary_cache WHERE locus_tag IS NULL")
        null_count = cursor.fetchone()[0]
        if null_count > 0:
            cursor.execute("UPDATE gene_summary_cache SET locus_tag = json_extract(data_json, '$.locus_tag') WHERE locus_tag IS NULL")
    except sqlite3.Error as error:
        logger.warning("Locus tag backfill migration skipped: %s", error)

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS gene_fasta_cache (
            uid TEXT PRIMARY KEY,
            fasta_text TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS gene_literature_cache (
            query TEXT PRIMARY KEY,
            data_json TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS gene_network_cache (
            query TEXT PRIMARY KEY,
            data_json TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS gene_expression_cache (
            query TEXT PRIMARY KEY,
            data_json TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS gene_domains_cache (
            uid TEXT PRIMARY KEY,
            data_json TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # Create high-performance indexes
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_gene_summary_name ON gene_summary_cache (name COLLATE NOCASE)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_gene_summary_chromosome ON gene_summary_cache (chromosome)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_gene_summary_locus ON gene_summary_cache (locus_tag)')

    # Earlier versions stored two placeholder genes and generated sequences; drop them.
    cursor.execute("DELETE FROM gene_summary_cache WHERE uid IN ('MeGBSS1', 'MeCMD2')")
    cursor.execute("DELETE FROM gene_fasta_cache WHERE uid IN ('MeGBSS1', 'MeCMD2') OR fasta_text LIKE '%| ID:%'")

    conn.commit()
    conn.close()

def get_search_cache(query: str):
    # 1. Check RAM Cache
    if query in _MEM_SEARCH_CACHE:
        return _MEM_SEARCH_CACHE[query]
    
    # 2. Check Redis Cache
    if redis_client:
        try:
            cached = redis_client.get(f"search:{query}")
            if cached:
                res = json.loads(cached)
                _MEM_SEARCH_CACHE[query] = res
                return res
        except _REDIS_ERRORS as error:
            logger.warning("Redis cache read failed: %s", error)

    # 3. Fallback to Disk DB
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT results_json FROM search_cache WHERE query = ?', (query,))
    row = cursor.fetchone()
    conn.close()
    if row:
        res = json.loads(row[0])
        _MEM_SEARCH_CACHE[query] = res
        return res
    return None

def set_search_cache(query: str, results: list):
    _MEM_SEARCH_CACHE[query] = results
    if redis_client:
        try:
            redis_client.setex(f"search:{query}", 86400, json.dumps(results))
        except _REDIS_ERRORS as error:
            logger.warning("Redis cache write failed: %s", error)

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        INSERT OR REPLACE INTO search_cache (query, results_json, timestamp) 
        VALUES (?, ?, CURRENT_TIMESTAMP)
    ''', (query, json.dumps(results)))
    conn.commit()
    conn.close()

def get_gene_summary(uid: str):
    if not uid:
        return None
    uid = str(uid).strip()

    if uid in _MEM_SUMMARY_CACHE:
        return _MEM_SUMMARY_CACHE[uid]
    
    if redis_client:
        try:
            cached = redis_client.get(f"summary:{uid}")
            if cached:
                res = json.loads(cached)
                _MEM_SUMMARY_CACHE[uid] = res
                return res
        except _REDIS_ERRORS as error:
            logger.warning("Redis cache read failed: %s", error)

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT data_json FROM gene_summary_cache WHERE uid = ?', (uid,))
    row = cursor.fetchone()
    conn.close()
    if row:
        try:
            res = present_gene(json.loads(row[0]))
            _MEM_SUMMARY_CACHE[uid] = res
            return res
        except _CACHE_DECODE_ERRORS as error:
            logger.warning("Skipping corrupt cache entry: %s", error)
    return None

def resolve_gene_id(gene_id: str):
    """
    Resolve any gene identifier (numeric UID, gene symbol, locus tag, LOC id)
    to its corresponding standardized gene record from the local 36,299 dataset.
    """
    if not gene_id:
        return None
    
    clean_id = str(gene_id).strip()
    
    # 1. Direct UID match
    direct = get_gene_summary(clean_id)
    if direct:
        return direct
    
    if clean_id.lower() in GENE_ALIASES:
        return get_gene_summary(GENE_ALIASES[clean_id.lower()])

    # 2. Extract numeric ID if prefixed with LOC or similar (e.g. LOC110616119 -> 110616119)
    loc_match = re.fullmatch(r'LOC(\d+)', clean_id, re.IGNORECASE)
    if loc_match:
        num_id = loc_match.group(1)
        res = get_gene_summary(num_id)
        if res:
            return res

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # 3. Exact match by Name or Locus Tag (case-insensitive)
    cursor.execute('''
        SELECT data_json FROM gene_summary_cache 
        WHERE name = ? COLLATE NOCASE OR locus_tag = ? COLLATE NOCASE 
        LIMIT 1
    ''', (clean_id, clean_id))
    row = cursor.fetchone()

    conn.close()

    if row:
        try:
            res = present_gene(json.loads(row[0]))
            # Cache resolved result for fast future lookup
            _MEM_SUMMARY_CACHE[clean_id] = res
            return res
        except _CACHE_DECODE_ERRORS as error:
            logger.warning("Skipping corrupt cache entry: %s", error)
            
    return None

def get_all_genes_paginated(page: int = 1, limit: int = 50, search: str = "", chromosome: str = ""):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    where_clauses = []
    params = []
    
    if chromosome and chromosome.strip().lower() not in ("all", "tất cả", "", "none"):
        chr_val = chromosome.strip()
        where_clauses.append("chromosome = ? COLLATE NOCASE")
        params.append(chr_val)
        
    if search and search.strip():
        s = f"%{search.strip()}%"
        where_clauses.append("(uid LIKE ? OR name LIKE ? OR description LIKE ? OR locus_tag LIKE ?)")
        params.extend([s, s, s, s])
        
    where_sql = (" WHERE " + " AND ".join(where_clauses)) if where_clauses else ""
    
    # Count total
    cursor.execute(f"SELECT COUNT(*) FROM gene_summary_cache{where_sql}", params)
    total = cursor.fetchone()[0]
    
    # Fetch page
    offset = max(0, (page - 1) * limit)
    query_sql = f"SELECT data_json FROM gene_summary_cache{where_sql} LIMIT ? OFFSET ?"
    cursor.execute(query_sql, params + [limit, offset])
    rows = cursor.fetchall()
    conn.close()
    
    genes = []
    for r in rows:
        try:
            g = present_gene(json.loads(r[0]))
            genes.append(g)
        except _CACHE_DECODE_ERRORS as error:
            logger.warning("Skipping corrupt cache entry: %s", error)
            
    total_pages = max(1, (total + limit - 1) // limit) if limit > 0 else 1
    return {
        "total": total,
        "page": page,
        "limit": limit,
        "total_pages": total_pages,
        "chromosome": chromosome if chromosome else "all",
        "genes": genes
    }

def get_chromosomes_list():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        SELECT chromosome, COUNT(*) 
        FROM gene_summary_cache 
        WHERE chromosome IS NOT NULL AND chromosome != ''
        GROUP BY chromosome 
        ORDER BY 
            CASE 
                WHEN chromosome = 'Unplaced' OR chromosome = 'Un' THEN 999 
                WHEN chromosome LIKE 'LG%' THEN 500 + CAST(SUBSTR(chromosome, 3) AS INTEGER)
                WHEN CAST(chromosome AS INTEGER) > 0 THEN CAST(chromosome AS INTEGER) 
                ELSE 998 
            END ASC
    ''')
    rows = cursor.fetchall()
    conn.close()
    return [{"chromosome": str(r[0]), "count": r[1]} for r in rows if r[0]]

def suggest_genes(query: str, limit: int = 8):
    """Fast type-ahead matches: names, locus tags and IDs by prefix, then descriptions by substring."""
    clean = (query or "").strip()
    if len(clean) < 2:
        return []
    escaped = clean.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    prefix, contains = f"{escaped}%", f"%{escaped}%"
    conn = sqlite3.connect(DB_PATH)
    try:
        rows = conn.execute('''
            SELECT data_json FROM gene_summary_cache
            WHERE name LIKE ? ESCAPE '\\' OR locus_tag LIKE ? ESCAPE '\\' OR uid LIKE ? ESCAPE '\\'
               OR (? AND description LIKE ? ESCAPE '\\')
            ORDER BY CASE
                WHEN name = ? COLLATE NOCASE OR uid = ? THEN 1
                WHEN name LIKE ? ESCAPE '\\' THEN 2
                WHEN locus_tag LIKE ? ESCAPE '\\' OR uid LIKE ? ESCAPE '\\' THEN 3
                ELSE 4 END, name
            LIMIT ?
        ''', (prefix, prefix, prefix, len(clean) >= 3, contains, clean, clean, prefix, prefix, prefix, limit)).fetchall()
    finally:
        conn.close()
    genes = []
    for row in rows:
        try:
            genes.append(present_gene(json.loads(row[0])))
        except _CACHE_DECODE_ERRORS as error:
            logger.warning("Skipping corrupt cache entry: %s", error)
    return genes


def search_local_genes(query: str, field: str = "all", limit: int = 50):
    if not query:
        return []
    
    clean_query = query.strip()
    if field in ("all", "id", "name") and clean_query.lower() in GENE_ALIASES:
        gene = get_gene_summary(GENE_ALIASES[clean_query.lower()])
        return [gene] if gene else []
    loc_match = re.search(r'^LOC(\d+)$', clean_query, re.IGNORECASE)
    loc_num = loc_match.group(1) if loc_match else None

    query_param = f"%{clean_query}%"
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    if field == "id":
        if loc_num:
            cursor.execute('''
                SELECT data_json FROM gene_summary_cache 
                WHERE uid = ? OR uid LIKE ? OR locus_tag LIKE ?
                LIMIT ?
            ''', (loc_num, f"{loc_num}%", query_param, limit))
        else:
            cursor.execute('''
                SELECT data_json FROM gene_summary_cache 
                WHERE uid LIKE ? OR locus_tag LIKE ?
                ORDER BY CASE WHEN uid = ? THEN 1 WHEN uid LIKE ? THEN 2 ELSE 3 END
                LIMIT ?
            ''', (query_param, query_param, clean_query, f"{clean_query}%", limit))
    elif field == "name":
        cursor.execute('''
            SELECT data_json FROM gene_summary_cache 
            WHERE name LIKE ? OR locus_tag LIKE ?
            ORDER BY CASE WHEN name = ? COLLATE NOCASE THEN 1 WHEN name LIKE ? THEN 2 ELSE 3 END
            LIMIT ?
        ''', (query_param, query_param, clean_query, f"{clean_query}%", limit))
    elif field == "description":
        cursor.execute('''
            SELECT data_json FROM gene_summary_cache 
            WHERE description LIKE ? 
            LIMIT ?
        ''', (query_param, limit))
    elif field == "chromosome":
        cursor.execute('''
            SELECT data_json FROM gene_summary_cache 
            WHERE chromosome = ? COLLATE NOCASE OR chromosome LIKE ?
            LIMIT ?
        ''', (clean_query, query_param, limit))
    else: # all
        if loc_num:
            cursor.execute('''
                SELECT data_json FROM gene_summary_cache 
                WHERE uid = ? OR uid LIKE ? OR name LIKE ? OR locus_tag LIKE ?
                LIMIT ?
            ''', (loc_num, f"{loc_num}%", query_param, query_param, limit))
        else:
            cursor.execute('''
                SELECT data_json FROM gene_summary_cache 
                WHERE uid LIKE ? 
                   OR name LIKE ? 
                   OR description LIKE ? 
                   OR locus_tag LIKE ?
                ORDER BY 
                    CASE 
                        WHEN uid = ? THEN 1
                        WHEN name = ? COLLATE NOCASE THEN 2
                        WHEN locus_tag = ? COLLATE NOCASE THEN 3
                        WHEN name LIKE ? THEN 4
                        WHEN uid LIKE ? THEN 5
                        ELSE 6 
                    END
                LIMIT ?
            ''', (query_param, query_param, query_param, query_param, clean_query, clean_query, clean_query, f"{clean_query}%", f"{clean_query}%", limit))
        
    rows = cursor.fetchall()
    conn.close()
    
    results = []
    for row in rows:
        try:
            g = present_gene(json.loads(row[0]))
            results.append(g)
        except _CACHE_DECODE_ERRORS as error:
            logger.warning("Skipping corrupt cache entry: %s", error)
    return results

def set_gene_summary(uid: str, data: dict):
    if not uid or not data:
        return
    uid = str(uid).strip()
    _MEM_SUMMARY_CACHE[uid] = data
    if redis_client:
        try:
            redis_client.setex(f"summary:{uid}", 86400, json.dumps(data))
        except _REDIS_ERRORS as error:
            logger.warning("Redis cache write failed: %s", error)

    name = data.get("name", "")
    desc = data.get("description", "")
    chrom = data.get("chromosome", "")
    locus = data.get("locus_tag", name)

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        INSERT OR REPLACE INTO gene_summary_cache (uid, name, description, chromosome, locus_tag, data_json, timestamp) 
        VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ''', (uid, name, desc, chrom, locus, json.dumps(data)))
    conn.commit()
    conn.close()

def get_gene_fasta(uid: str):
    if not uid:
        return None
    uid = str(uid).strip()

    if uid in _MEM_FASTA_CACHE:
        return _MEM_FASTA_CACHE[uid]

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT fasta_text FROM gene_fasta_cache WHERE uid = ?', (uid,))
    row = cursor.fetchone()
    conn.close()
    if row:
        try:
            res = json.loads(row[0])
        except (json.JSONDecodeError, TypeError):
            res = row[0]
        _MEM_FASTA_CACHE[uid] = res
        return res
    return None

def set_gene_fasta(uid: str, fasta_data):
    if not uid or not fasta_data:
        return
    uid = str(uid).strip()
    _MEM_FASTA_CACHE[uid] = fasta_data
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    fasta_str = json.dumps(fasta_data) if isinstance(fasta_data, dict) else str(fasta_data)
    cursor.execute('''
        INSERT OR REPLACE INTO gene_fasta_cache (uid, fasta_text, timestamp) 
        VALUES (?, ?, CURRENT_TIMESTAMP)
    ''', (uid, fasta_str))
    conn.commit()
    conn.close()

def get_stats():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT COUNT(*) FROM search_cache')
    total_searches = cursor.fetchone()[0]
    cursor.execute('SELECT COUNT(*) FROM gene_summary_cache')
    total_genes = cursor.fetchone()[0]
    conn.close()
    return {
        "total_searches_cached": total_searches,
        "total_genes_indexed": total_genes,
        "total_fastas_downloaded": sequence_store.count()
    }

def get_all_cached_genes():
    global _MEM_ALL_GENES_CACHE, _MEM_ALL_GENES_TIMESTAMP
    # Cache in memory for 10 minutes (600s) to speed up BLAST searches
    now = time.time()
    if _MEM_ALL_GENES_CACHE is not None and (now - _MEM_ALL_GENES_TIMESTAMP < 600):
        return _MEM_ALL_GENES_CACHE

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        SELECT s.uid, s.data_json, f.fasta_text 
        FROM gene_summary_cache s
        LEFT JOIN gene_fasta_cache f ON s.uid = f.uid
    ''')
    rows = cursor.fetchall()
    conn.close()
    
    results = []
    for row in rows:
        try:
            summary = json.loads(row[1])
            fasta = row[2]
            summary['fasta'] = fasta
            results.append(summary)
        except _CACHE_DECODE_ERRORS as error:
            logger.warning("Skipping corrupt cache entry: %s", error)

    _MEM_ALL_GENES_CACHE = results
    _MEM_ALL_GENES_TIMESTAMP = now
    return results

def get_external_cache(table: str, key_col: str, key_val: str):
    cache_key = f"{table}:{key_val}"
    if cache_key in _MEM_EXTERNAL_CACHE:
        return _MEM_EXTERNAL_CACHE[cache_key]

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute(f'SELECT data_json FROM {table} WHERE {key_col} = ?', (key_val,))
    row = cursor.fetchone()
    conn.close()
    if row:
        try:
            res = json.loads(row[0])
            _MEM_EXTERNAL_CACHE[cache_key] = res
            return res
        except _CACHE_DECODE_ERRORS as error:
            logger.warning("Skipping corrupt cache entry: %s", error)
    return None

def set_external_cache(table: str, key_col: str, key_val: str, data):
    cache_key = f"{table}:{key_val}"
    _MEM_EXTERNAL_CACHE[cache_key] = data
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute(f'''
        INSERT OR REPLACE INTO {table} ({key_col}, data_json, timestamp) 
        VALUES (?, ?, CURRENT_TIMESTAMP)
    ''', (key_val, json.dumps(data)))
    conn.commit()
    conn.close()

init_db()
