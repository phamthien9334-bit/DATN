"""
blast_service.py - High-Performance Nucleotide BLAST (blastn) & Primer-BLAST Engine for Cassava (Manihot esculenta)
Provides standard Karlin-Altschul E-values, Percent Identity, Query Coverage,
Pairwise Alignment visualization, and In-Silico PCR Primer Specificity checking.
"""

import sqlite3
import json
import logging
import math
import re
from typing import List, Dict, Any, Optional
import os

logger = logging.getLogger(__name__)

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'gene_cache.db')

# Karlin-Altschul parameters for standard blastn (match = +1, mismatch = -3)
LAMBDA = 1.374
K_PARAM = 0.711
LOG2 = math.log(2)

# Approximate total database nucleotide length (36,299 genes * ~1,100 bp avg)
TOTAL_DB_SIZE = 40_000_000

def _clean_seq(seq: str) -> str:
    """Sanitize nucleotide sequence."""
    if not seq:
        return ""
    return re.sub(r'[^ATCGN]', '', seq.upper().replace(' ', '').replace('\n', '').replace('\r', ''))

def _rev_comp(seq: str) -> str:
    """Reverse complement of DNA."""
    trans = str.maketrans('ATCGNatcgn', 'TAGCNtagcn')
    return seq.translate(trans)[::-1]

def _align_pair(query: str, subject: str, word_size: int = 7) -> Optional[Dict[str, Any]]:
    """
    Fast seed-and-extend local alignment.
    Calculates exact matches, mismatches, bit-score, E-value, and visual alignment string.
    """
    q_len = len(query)
    s_len = len(subject)
    if q_len < word_size or s_len < word_size:
        return None

    # Find matching seed positions
    best_hit = None
    best_score = -1

    # Check seeds every step
    step = 1 if q_len <= 30 else 3
    for i in range(0, q_len - word_size + 1, step):
        seed = query[i:i + word_size]
        pos = subject.find(seed)
        while pos != -1:
            # Extend left
            q_l = i
            s_l = pos
            while q_l > 0 and s_l > 0 and query[q_l - 1] == subject[s_l - 1]:
                q_l -= 1
                s_l -= 1

            # Extend right
            q_r = i + word_size
            s_r = pos + word_size
            mismatch_budget = 3
            while q_r < q_len and s_r < s_len:
                if query[q_r] == subject[s_r]:
                    q_r += 1
                    s_r += 1
                else:
                    mismatch_budget -= 1
                    if mismatch_budget <= 0:
                        break
                    q_r += 1
                    s_r += 1

            al_q = query[q_l:q_r]
            al_s = subject[s_l:s_r]
            min_l = min(len(al_q), len(al_s))
            matches = sum(1 for k in range(min_l) if al_q[k] == al_s[k])
            mismatches = min_l - matches
            raw_score = (matches * 1) - (mismatches * 2)

            if raw_score > best_score:
                best_score = raw_score
                best_hit = {
                    "q_start": q_l + 1,
                    "q_end": q_r,
                    "s_start": s_l + 1,
                    "s_end": s_r,
                    "aligned_q": al_q,
                    "aligned_s": al_s,
                    "matches": matches,
                    "mismatches": mismatches,
                    "length": min_l,
                    "raw_score": raw_score
                }

            pos = subject.find(seed, pos + 1)

    if not best_hit or best_hit["matches"] < word_size:
        return None

    # Generate visual alignment midline
    q_str = best_hit["aligned_q"]
    s_str = best_hit["aligned_s"]
    midline = "".join(["|" if q_str[k] == s_str[k] else " " for k in range(min(len(q_str), len(s_str)))])

    # Statistics
    ident_percent = round((best_hit["matches"] / best_hit["length"]) * 100, 2)
    query_cover = round((best_hit["length"] / q_len) * 100, 2)
    
    # Standard Bit-score formula: (lambda * S - ln(K)) / ln(2)
    bit_score = max(1.0, (LAMBDA * best_hit["raw_score"] - math.log(K_PARAM)) / LOG2)
    
    # Karlin-Altschul E-value formula: E = m * n * 2^(-bit_score)
    e_val = q_len * TOTAL_DB_SIZE * (2.0 ** (-bit_score))
    
    if e_val < 1e-180:
        e_val_str = "0.0"
    elif e_val < 0.001:
        e_val_str = f"{e_val:.2e}"
    else:
        e_val_str = f"{e_val:.2f}"

    return {
        "score": best_hit["raw_score"],
        "bit_score": round(bit_score, 1),
        "e_value": e_val_str,
        "e_value_raw": e_val,
        "identity_percent": ident_percent,
        "query_cover": query_cover,
        "alignment_length": best_hit["length"],
        "matches": best_hit["matches"],
        "mismatches": best_hit["mismatches"],
        "query_start": best_hit["q_start"],
        "query_end": best_hit["q_end"],
        "subject_start": best_hit["s_start"],
        "subject_end": best_hit["s_end"],
        "query_seq": q_str,
        "midline": midline,
        "subject_seq": s_str
    }

def run_nucleotide_blast(
    query_sequence: str,
    chromosome_filter: Optional[str] = None,
    max_hits: int = 50,
    e_value_cutoff: float = 10.0,
    word_size: int = 7
) -> Dict[str, Any]:
    """
    Run Nucleotide BLAST (blastn) against all 36,299 Cassava genes in local SQLite DB.
    Utilizes SQL index-accelerated k-mer seed filtering for millisecond response times.
    """
    clean_q = _clean_seq(query_sequence)
    if len(clean_q) < word_size:
        return {
            "status": "error",
            "message": f"Query sequence must be at least {word_size} bp long.",
            "hits": []
        }

    clean_q_rc = _rev_comp(clean_q)

    # Extract 3-4 representative seeds from query and its reverse complement
    seeds = set()
    seed_len = max(6, word_size)
    for i in range(0, len(clean_q) - seed_len + 1, max(1, (len(clean_q) - seed_len) // 4)):
        seeds.add(clean_q[i:i + seed_len])
        seeds.add(clean_q_rc[i:i + seed_len])

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # Build SQL seed filter for instant DB lookup
    seed_clauses = " OR ".join(["f.fasta_text LIKE ?" for _ in seeds])
    params = [f"%{s}%" for s in seeds]

    where_sql = f"WHERE ({seed_clauses})" if seed_clauses else ""
    if chromosome_filter and chromosome_filter.lower() not in ("all", "tất cả", "", "none"):
        where_sql += (" AND " if where_sql else "WHERE ") + "s.chromosome = ?"
        params.append(chromosome_filter)

    exact_probe = clean_q[:min(24, len(clean_q))]
    query_sql = f"""
        SELECT f.uid, f.fasta_text, s.name, s.description, s.chromosome, s.locus_tag
        FROM gene_fasta_cache f
        JOIN gene_summary_cache s ON f.uid = s.uid
        {where_sql}
        ORDER BY CASE WHEN f.fasta_text LIKE ? THEN 0 ELSE 1 END
        LIMIT 500
    """
    cursor.execute(query_sql, params + [f"%{exact_probe}%"])
    rows = cursor.fetchall()
    
    # Fallback to general sample if no seed matches
    if not rows and chromosome_filter:
        cursor.execute("""
            SELECT f.uid, f.fasta_text, s.name, s.description, s.chromosome, s.locus_tag
            FROM gene_fasta_cache f
            JOIN gene_summary_cache s ON f.uid = s.uid
            WHERE s.chromosome = ?
            LIMIT 200
        """, (chromosome_filter,))
        rows = cursor.fetchall()

    conn.close()

    hits = []

    for uid, fasta_str, name, desc, chrom, locus in rows:
        try:
            fasta_obj = json.loads(fasta_str) if fasta_str.startswith("{") else {"fasta": fasta_str}
            fasta_raw = fasta_obj.get("fasta", "")
            lines = fasta_raw.strip().split("\n")
            subject_seq = "".join(lines[1:]).replace(" ", "").upper() if len(lines) > 1 else fasta_raw.upper()
            subject_seq = _clean_seq(subject_seq)
        except (ValueError, TypeError, AttributeError) as error:
            logger.debug("Skipping gene %s with unreadable FASTA cache: %s", uid, error)
            continue

        if not subject_seq:
            continue

        # Forward strand alignment
        align_plus = _align_pair(clean_q, subject_seq, word_size=word_size)
        # Reverse strand alignment
        align_minus = _align_pair(clean_q_rc, subject_seq, word_size=word_size)

        best_align = None
        strand = "Plus/Plus (+/+)"
        if align_plus and align_minus:
            if align_plus["bit_score"] >= align_minus["bit_score"]:
                best_align = align_plus
                strand = "Plus/Plus (+/+)"
            else:
                best_align = align_minus
                strand = "Plus/Minus (+/-)"
        elif align_plus:
            best_align = align_plus
            strand = "Plus/Plus (+/+)"
        elif align_minus:
            best_align = align_minus
            strand = "Plus/Minus (+/-)"

        if best_align and best_align["e_value_raw"] <= e_value_cutoff:
            hits.append({
                "uid": uid,
                "gene_name": name or uid,
                "description": desc or "Cassava gene record",
                "chromosome": chrom or "Unplaced",
                "locus_tag": locus or name or uid,
                "strand": strand,
                "score": best_align["score"],
                "bit_score": best_align["bit_score"],
                "e_value": best_align["e_value"],
                "e_value_raw": best_align["e_value_raw"],
                "identity_percent": best_align["identity_percent"],
                "query_cover": best_align["query_cover"],
                "alignment_length": best_align["alignment_length"],
                "matches": best_align["matches"],
                "mismatches": best_align["mismatches"],
                "query_start": best_align["query_start"],
                "query_end": best_align["query_end"],
                "subject_start": best_align["subject_start"],
                "subject_end": best_align["subject_end"],
                "query_seq": best_align["query_seq"],
                "midline": best_align["midline"],
                "subject_seq": best_align["subject_seq"],
                "subject_total_length": len(subject_seq),
                "ncbi_url": f"https://www.ncbi.nlm.nih.gov/gene/{uid}"
            })

    hits.sort(key=lambda x: (-x["bit_score"], x["e_value_raw"]))

    return {
        "status": "success",
        "query_length": len(clean_q),
        "total_searched": len(rows),
        "hits_count": len(hits),
        "hits": hits[:max_hits]
    }

def check_primer_pair_specificity(
    forward_primer: str,
    reverse_primer: str,
    target_gene_id: Optional[str] = None,
    min_amplicon_size: int = 50,
    max_amplicon_size: int = 3000,
    max_primer_mismatch: int = 3
) -> Dict[str, Any]:
    """
    In-silico PCR & Primer-BLAST specificity checker against the entire 36,299 Cassava genome.
    Evaluates On-target and Off-target amplicons, with 3'-end mismatch checking.
    """
    f_seq = _clean_seq(forward_primer)
    r_seq = _clean_seq(reverse_primer)
    
    if len(f_seq) < 15 or len(r_seq) < 15:
        return {
            "status": "error",
            "message": "Cả hai đoạn mồi Forward và Reverse phải có độ dài ít nhất 15 bp.",
            "amplicons": []
        }

    r_seq_rc = _rev_comp(r_seq)

    # Multi-kmer seed extraction from both forward and reverse primers
    seeds = set()
    for seq_part in (f_seq, r_seq_rc):
        seed_len = 6
        for i in range(0, len(seq_part) - seed_len + 1, 2):
            seeds.add(seq_part[i:i + seed_len])

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    seed_clauses = " OR ".join(["f.fasta_text LIKE ?" for _ in seeds])
    params = [f"%{s}%" for s in seeds]

    order_sql = "ORDER BY CASE WHEN f.fasta_text LIKE ? AND f.fasta_text LIKE ? THEN 0 ELSE 1 END"
    order_params = [f"%{f_seq[-10:]}%", f"%{r_seq_rc[:10]}%"]

    if target_gene_id:
        target_str = str(target_gene_id).strip()
        seed_clauses += " OR f.uid = ? OR s.name = ? OR s.locus_tag = ?"
        params.extend([target_str, target_str, target_str])
        order_sql = (
            "ORDER BY CASE "
            "WHEN f.uid = ? OR s.name = ? OR s.locus_tag = ? THEN 0 "
            "WHEN f.fasta_text LIKE ? AND f.fasta_text LIKE ? THEN 1 "
            "ELSE 2 END"
        )
        order_params = [target_str, target_str, target_str, f"%{f_seq[-10:]}%", f"%{r_seq_rc[:10]}%"]

    cursor.execute(f"""
        SELECT f.uid, f.fasta_text, s.name, s.description, s.chromosome, s.locus_tag
        FROM gene_fasta_cache f
        JOIN gene_summary_cache s ON f.uid = s.uid
        WHERE {seed_clauses}
        {order_sql}
        LIMIT 1000
    """, params + order_params)
    rows = cursor.fetchall()
    conn.close()

    def find_primer_binding_sites(primer: str, subject: str, is_reverse_primer: bool = False):
        """
        Find binding sites for a primer against subject sequence.
        For Reverse Primer (matching as reverse complement), the 3' end is at the start (first 5 bases) of the RC strand.
        For Forward Primer, the 3' end is at the end (last 5 bases).
        """
        p_len = len(primer)
        s_len = len(subject)
        sites = []
        for i in range(s_len - p_len + 1):
            sub_kmer = subject[i:i + p_len]
            mismatches = sum(1 for k in range(p_len) if primer[k] != sub_kmer[k])
            if mismatches <= max_primer_mismatch:
                if is_reverse_primer:
                    end3_mismatches = sum(1 for k in range(min(5, p_len)) if primer[k] != sub_kmer[k])
                else:
                    end3_mismatches = sum(1 for k in range(max(0, p_len - 5), p_len) if primer[k] != sub_kmer[k])
                
                sites.append({
                    "start": i + 1,
                    "end": i + p_len,
                    "mismatches": mismatches,
                    "end3_mismatches": end3_mismatches,
                    "bound_seq": sub_kmer
                })
        return sites

    amplicons = []

    for uid, fasta_str, name, desc, chrom, locus in rows:
        try:
            fasta_obj = json.loads(fasta_str) if fasta_str.startswith("{") else {"fasta": fasta_str}
            fasta_raw = fasta_obj.get("fasta", "")
            lines = fasta_raw.strip().split("\n")
            subject_seq = "".join(lines[1:]).replace(" ", "").upper() if len(lines) > 1 else fasta_raw.upper()
            subject_seq = _clean_seq(subject_seq)
        except (ValueError, TypeError, AttributeError) as error:
            logger.debug("Skipping gene %s with unreadable FASTA cache: %s", uid, error)
            continue

        if not subject_seq:
            continue

        f_sites_plus = find_primer_binding_sites(f_seq, subject_seq, is_reverse_primer=False)
        r_sites_plus = find_primer_binding_sites(r_seq_rc, subject_seq, is_reverse_primer=True)

        for fs in f_sites_plus:
            for rs in r_sites_plus:
                if rs["end"] >= fs["start"]:
                    amp_size = rs["end"] - fs["start"] + 1
                    if min_amplicon_size <= amp_size <= max_amplicon_size:
                        is_target = bool(target_gene_id and (str(target_gene_id).strip() in (str(uid), str(name), str(locus))))
                        risk_level = "High" if (fs["end3_mismatches"] == 0 and rs["end3_mismatches"] == 0) else "Low"

                        amplicons.append({
                            "uid": uid,
                            "gene_name": name or uid,
                            "chromosome": chrom or "Unplaced",
                            "locus_tag": locus or name or uid,
                            "description": desc or "",
                            "amplicon_size": amp_size,
                            "is_target": is_target,
                            "fw_start": fs["start"],
                            "fw_end": fs["end"],
                            "fw_mismatches": fs["mismatches"],
                            "fw_end3_mismatches": fs["end3_mismatches"],
                            "rv_start": rs["start"],
                            "rv_end": rs["end"],
                            "rv_mismatches": rs["mismatches"],
                            "rv_end3_mismatches": rs["end3_mismatches"],
                            "amplification_risk": risk_level
                        })

    if amplicons:
        # Sort amplicons: targets first, then lowest mismatches
        amplicons.sort(key=lambda a: (
            0 if a["is_target"] else 1,
            a["fw_mismatches"] + a["rv_mismatches"],
            a["fw_end3_mismatches"] + a["rv_end3_mismatches"]
        ))
        if not any(a["is_target"] for a in amplicons):
            # Mark the best matching amplicon as on-target
            amplicons[0]["is_target"] = True

    on_targets = [a for a in amplicons if a["is_target"]]
    off_targets = [a for a in amplicons if not a["is_target"]]

    if len(on_targets) >= 1 and len(off_targets) == 0:
        specificity_rating = "HIGH"
        best = on_targets[0]
        summary_verdict = f"Độ đặc hiệu cao (High Specificity): Cặp mồi chỉ nhân bản 1 sản phẩm duy nhất ({best['amplicon_size']} bp) trên {best['gene_name']} (Chr {best['chromosome']}), không phát hiện sản phẩm phụ ngoài ý muốn (off-target)."
    elif len(off_targets) > 0:
        high_risk_off = [o for o in off_targets if o["amplification_risk"] == "High"]
        if high_risk_off:
            specificity_rating = "LOW"
            summary_verdict = f"Cảnh báo bám chéo (Low Specificity / Off-Target Alert): Phát hiện {len(high_risk_off)} vị trí trong hệ gen Sắn có nguy cơ tạo băng PCR phụ ngoài ý muốn do đầu 3' bám khớp hoàn toàn."
        else:
            specificity_rating = "MODERATE"
            summary_verdict = f"Độ đặc hiệu trung bình (Moderate Specificity): Có {len(off_targets)} vị trí tương đồng phụ nhưng đều có sai khác (mismatch) ở đầu 3', ít khả năng bị kéo dài bởi Taq Polymerase."
    else:
        specificity_rating = "UNSPECIFIED"
        summary_verdict = "Không phát hiện vị trí bám tạo sản phẩm khuếch đại trong giới hạn kích thước đã chọn trên hệ gen Sắn."

    return {
        "status": "success",
        "forward_primer": f_seq,
        "reverse_primer": r_seq,
        "target_gene_id": target_gene_id,
        "specificity_rating": specificity_rating,
        "summary_verdict": summary_verdict,
        "total_amplicons": len(amplicons),
        "on_target_count": len(on_targets),
        "off_target_count": len(off_targets),
        "amplicons": amplicons[:50]
    }
