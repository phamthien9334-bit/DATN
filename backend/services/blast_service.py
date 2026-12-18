"""Nucleotide search and in-silico PCR against real cassava coding sequences.

Both tools scan every coding sequence in services.sequence_store. The search
finds ungapped local alignments (match +2, mismatch -3), so an insertion or
deletion splits a match. Introns and intergenic regions are not in the store,
and results say so.
"""

import math
import re
from typing import Any, Dict, Optional

import numpy as np

from services import gene_cache, sequence_store

MATCH, MISMATCH = 2, -3
# Karlin-Altschul parameters of the ungapped +2/-3 scoring system.
LAMBDA, K_PARAM = 0.634, 0.408

MAX_QUERY_LENGTH = 20_000
MAX_CANDIDATES = 400
MAX_BINDING_SITES = 5_000
SCOPE = "coding_sequences"

NO_DATA = {
    "status": "error",
    "code": "no_sequence_data",
    "message": "Máy chủ chưa có dữ liệu trình tự gen sắn. Quản trị viên cần chạy scripts/import_cds.py.",
}


def _clean_seq(sequence: str) -> str:
    lines = [line for line in (sequence or "").splitlines() if not line.startswith(">")]
    return re.sub(r"[^ATCGN]", "", "".join(lines).upper().replace("U", "T"))


def _rev_comp(sequence: str) -> str:
    return sequence.translate(str.maketrans("ATCGN", "TAGCN"))[::-1]


def _gene_info(gene: Dict[str, Any]) -> Dict[str, Any]:
    record = gene_cache.get_gene_summary(gene["uid"]) or {}
    return {
        "uid": gene["uid"],
        "gene_name": gene["symbol"],
        "description": record.get("description") or gene["protein"],
        "chromosome": gene["chromosome"],
        "locus_tag": record.get("locus_tag") or gene["symbol"],
        "ncbi_url": f"https://www.ncbi.nlm.nih.gov/gene/{gene['uid']}",
    }


def _words(codes: np.ndarray, size: int):
    """Integer code of the word starting at each position, and which are unambiguous."""
    count = len(codes) - size + 1
    # Build long words from pairs of shorter ones instead of one base at a time.
    blocks = {1: codes & 3}
    length = 1
    while length * 2 <= size:
        half = blocks[length]
        dtype = np.uint8 if length * 2 <= 4 else np.uint16 if length * 2 <= 8 else np.uint32
        blocks[length * 2] = (half[:-length].astype(dtype) << (2 * length)) | half[length:]
        length *= 2
    words = np.zeros(count, dtype=np.uint16 if size <= 8 else np.uint32)
    offset = 0
    for length in sorted(blocks, reverse=True):
        if offset + length <= size:
            words <<= 2 * length
            words |= blocks[length][offset:offset + count]
            offset += length

    valid = np.ones(count, dtype=bool)
    ambiguous = np.flatnonzero(codes > 3)
    for offset in range(size):
        starts = ambiguous - offset
        valid[starts[(starts >= 0) & (starts < count)]] = False
    return words, valid


def _candidates(index, database, query_codes: np.ndarray, size: int):
    """Yield (gene, diagonal) pairs with the most shared words."""
    words, valid = database
    query_words, query_valid = _words(query_codes, size)
    query_positions = np.flatnonzero(query_valid)
    if not len(query_positions):
        return []

    order = query_positions[np.argsort(query_words[query_positions], kind="stable")]
    sorted_words = query_words[order]
    present = np.zeros(4 ** size, dtype=bool)
    present[sorted_words] = True
    hits = np.flatnonzero(present[words] & valid)
    if not len(hits):
        return []

    first = np.searchsorted(sorted_words, words[hits], side="left")
    repeats = np.searchsorted(sorted_words, words[hits], side="right") - first
    subject = np.repeat(hits, repeats)
    within = np.arange(len(subject)) - np.repeat(np.cumsum(repeats) - repeats, repeats)
    query = order[np.repeat(first, repeats) + within]

    genes = index.gene_at(subject)
    diagonals = subject - index.starts[genes] - query
    width = int(index.lengths.max()) + MAX_QUERY_LENGTH + 1
    keys, counts = np.unique(genes * (2 * width) + diagonals + width, return_counts=True)
    best = np.argsort(-counts, kind="stable")[:MAX_CANDIDATES]
    return [(int(k // (2 * width)), int(k % (2 * width)) - width) for k in keys[best]]


def _best_segment(query: np.ndarray, subject: np.ndarray, diagonal: int):
    """Highest-scoring ungapped segment on one diagonal: (score, query start, length)."""
    start = max(0, -diagonal)
    stop = min(len(query), len(subject) - diagonal)
    q, s = query[start:stop], subject[start + diagonal:stop + diagonal]
    scores = np.where((q == s) & (q < 4), MATCH, MISMATCH)
    total = np.concatenate(([0], np.cumsum(scores)))
    gain = total - np.minimum.accumulate(total)
    end = int(gain.argmax())
    begin = int(total[:end + 1].argmin())
    return int(gain[end]), start + begin, end - begin


def run_nucleotide_blast(
    query_sequence: str,
    chromosome_filter: Optional[str] = None,
    max_hits: int = 50,
    e_value_cutoff: float = 10.0,
    word_size: int = 11,
) -> Dict[str, Any]:
    query = _clean_seq(query_sequence)
    if len(query) < 15:
        return {"status": "error", "message": "Trình tự cần có ít nhất 15 nucleotide.", "hits": []}
    if len(query) > MAX_QUERY_LENGTH:
        return {
            "status": "error",
            "message": f"Trình tự dài quá {MAX_QUERY_LENGTH:,} nucleotide. Hãy tách thành các đoạn ngắn hơn.".replace(",", "."),
            "hits": [],
        }
    index = sequence_store.get_index()
    if index is None:
        return {**NO_DATA, "hits": []}

    # Short words on a long query match almost every gene by chance.
    size = max(7, min(word_size, 12))
    if len(query) > 60:
        size = max(size, 11)
    chromosome = (chromosome_filter or "").strip().lower()
    chromosome = "" if chromosome in ("all", "tất cả", "none") else chromosome

    database = _words(index.codes, size)
    best = {}
    for strand, text in (("Plus/Plus (+/+)", query), ("Plus/Minus (+/-)", _rev_comp(query))):
        codes = sequence_store.encode(text)
        for gene_number, diagonal in _candidates(index, database, codes, size):
            begin = index.starts[gene_number]
            subject = index.codes[begin:begin + index.lengths[gene_number]]
            score, q_start, length = _best_segment(codes, subject, diagonal)
            if score > best.get(gene_number, (0,))[0]:
                best[gene_number] = (score, strand, text, q_start, diagonal, length)

    hits = []
    for gene_number, (score, strand, text, q_start, diagonal, length) in best.items():
        gene = index.genes[gene_number]
        if chromosome and gene["chromosome"].lower() != chromosome:
            continue
        bit_score = (LAMBDA * score - math.log(K_PARAM)) / math.log(2)
        e_value = len(query) * index.total_bases * 2.0 ** -bit_score
        if e_value > e_value_cutoff:
            continue
        s_start = q_start + diagonal
        offset = int(index.starts[gene_number]) + s_start
        query_part = text[q_start:q_start + length]
        subject_part = index.text[offset:offset + length]
        midline = "".join("|" if a == b else " " for a, b in zip(query_part, subject_part))
        matches = midline.count("|")
        minus = strand.startswith("Plus/Minus")
        hits.append({
            **_gene_info(gene),
            "strand": strand,
            "score": score,
            "bit_score": round(bit_score, 1),
            "e_value": "0.0" if e_value < 1e-180 else f"{e_value:.2e}" if e_value < 0.001 else f"{e_value:.2f}",
            "e_value_raw": e_value,
            "identity_percent": round(100 * matches / length, 2),
            "query_cover": round(100 * length / len(query), 2),
            "alignment_length": length,
            "matches": matches,
            "mismatches": length - matches,
            # Positions always refer to the sequence as the user typed it.
            "query_start": len(query) - q_start if minus else q_start + 1,
            "query_end": len(query) - q_start - length + 1 if minus else q_start + length,
            "subject_start": s_start + 1,
            "subject_end": s_start + length,
            "query_seq": query_part,
            "midline": midline,
            "subject_seq": subject_part,
            "subject_total_length": int(index.lengths[gene_number]),
        })

    hits.sort(key=lambda hit: -hit["bit_score"])
    return {
        "status": "success",
        "scope": SCOPE,
        "source": sequence_store.SOURCE_LABEL,
        "query_length": len(query),
        "total_searched": sum(1 for g in index.genes if not chromosome or g["chromosome"].lower() == chromosome),
        "hits_count": len(hits),
        "hits": hits[:max_hits],
    }


def _binding_sites(index, words_by_size, primer: str, max_mismatch: int, three_prime_first: bool):
    """Positions where the primer matches, as {gene: [(start, mismatches, 3'-end mismatches)]}."""
    codes = sequence_store.encode(primer)
    # With at most N mismatches, one of N+1 separate pieces must match exactly.
    pieces = max_mismatch + 1
    size = min(len(codes) // pieces, 8)
    if size not in words_by_size:
        words_by_size[size] = _words(index.codes, size)
    words, valid = words_by_size[size]
    primer_words, _ = _words(codes, size)
    last_start = len(index.codes) - len(codes)
    found = []
    for piece in range(pieces):
        offset = piece * size
        starts = np.flatnonzero((words == primer_words[offset]) & valid) - offset
        found.append(starts[(starts >= 0) & (starts <= last_start)])
    positions = np.unique(np.concatenate(found))

    mismatches = np.zeros(len(positions), dtype=np.uint8)
    blocked = np.zeros(len(positions), dtype=bool)
    for offset, code in enumerate(codes):
        part = index.codes[positions + offset]
        mismatches += part != code
        blocked |= part == 4
    keep = (mismatches <= max_mismatch) & ~blocked
    positions, mismatches = positions[keep], mismatches[keep]
    truncated = len(positions) > MAX_BINDING_SITES
    best = np.argsort(mismatches, kind="stable")[:MAX_BINDING_SITES]
    positions, mismatches = positions[best], mismatches[best]
    end = range(5) if three_prime_first else range(len(codes) - 5, len(codes))

    sites = {}
    for position, count, gene_number in zip(positions, mismatches, index.gene_at(positions)):
        end_mismatches = sum(int(index.codes[position + k] != codes[k]) for k in end)
        sites.setdefault(int(gene_number), []).append(
            (int(position - index.starts[gene_number]), int(count), end_mismatches)
        )
    return sites, truncated


def check_primer_pair_specificity(
    forward_primer: str,
    reverse_primer: str,
    target_gene_id: Optional[str] = None,
    min_amplicon_size: int = 50,
    max_amplicon_size: int = 3000,
    max_primer_mismatch: int = 3,
) -> Dict[str, Any]:
    """Find every product the pair could amplify from the stored coding sequences."""
    forward, reverse = _clean_seq(forward_primer), _clean_seq(reverse_primer)
    if not (15 <= len(forward) <= 60 and 15 <= len(reverse) <= 60):
        return {
            "status": "error",
            "message": "Mỗi mồi Forward và Reverse phải dài từ 15 đến 60 bp.",
            "amplicons": [],
        }
    index = sequence_store.get_index()
    if index is None:
        return {**NO_DATA, "amplicons": []}

    target_record = gene_cache.resolve_gene_id(target_gene_id) if target_gene_id else None
    target_uid = str(target_record["uid"]) if target_record else ""
    target_in_data = any(gene["uid"] == target_uid for gene in index.genes)

    limit = max(0, min(max_primer_mismatch, 5))
    primers = {"F": forward, "R": reverse}
    left, right, words_by_size, truncated = {}, {}, {}, False
    for name, primer in primers.items():
        left[name], cut_left = _binding_sites(index, words_by_size, primer, limit, False)
        right[name], cut_right = _binding_sites(index, words_by_size, _rev_comp(primer), limit, True)
        truncated |= cut_left or cut_right

    amplicons = []
    # Either primer can prime either strand, also against itself.
    for left_name, right_name in (("F", "R"), ("R", "F"), ("F", "F"), ("R", "R")):
        for gene_number, left_sites in left[left_name].items():
            for start, left_mis, left_end in left_sites:
                for r_start, right_mis, right_end in right[right_name].get(gene_number, ()):
                    stop = r_start + len(primers[right_name])
                    if r_start < start or not min_amplicon_size <= stop - start <= max_amplicon_size:
                        continue
                    gene = index.genes[gene_number]
                    amplicons.append({
                        **_gene_info(gene),
                        "amplicon_size": stop - start,
                        "is_target": gene["uid"] == target_uid,
                        "primers": f"{left_name}/{right_name}",
                        "fw_start": start + 1,
                        "fw_end": start + len(primers[left_name]),
                        "fw_mismatches": left_mis,
                        "fw_end3_mismatches": left_end,
                        "rv_start": r_start + 1,
                        "rv_end": stop,
                        "rv_mismatches": right_mis,
                        "rv_end3_mismatches": right_end,
                        "amplification_risk": "High" if left_end == right_end == 0 else "Low",
                    })

    amplicons.sort(key=lambda a: (
        not a["is_target"], a["amplification_risk"] != "High", a["fw_mismatches"] + a["rv_mismatches"],
    ))
    on_target = [a for a in amplicons if a["is_target"]]
    others = [a for a in amplicons if not a["is_target"]]
    likely_others = [a for a in others if a["amplification_risk"] == "High"]
    total = f"{len(index.genes):,}".replace(",", ".")
    scope_note = f" Phạm vi quét: {total} trình tự mã hóa (CDS), chưa gồm intron và vùng liên gen."

    if target_gene_id and not target_in_data:
        rating = "UNSPECIFIED"
        verdict = f"Không có trình tự CDS của gen đích \"{target_gene_id}\" nên chưa kết luận được độ đặc hiệu. Tìm thấy {len(amplicons)} sản phẩm ở các gen khác."
    elif not amplicons:
        rating = "UNSPECIFIED"
        verdict = "Không tìm thấy sản phẩm PCR nào trong giới hạn kích thước đã chọn. Mồi có thể nằm trên intron, vùng không mã hóa hoặc vắt qua ranh giới exon."
    elif not target_gene_id:
        likely = [a for a in amplicons if a["amplification_risk"] == "High"]
        if len(likely) == 1:
            rating = "HIGH" if len(amplicons) == 1 else "MODERATE"
            verdict = f"Có 1 sản phẩm khớp tốt đầu 3': {likely[0]['amplicon_size']} bp trên {likely[0]['gene_name']} (NST {likely[0]['chromosome']}), và {len(amplicons) - 1} sản phẩm yếu hơn. Bạn chưa chọn gen đích, hãy tự kiểm tra đây có phải gen cần nhân không."
        else:
            rating = "LOW" if likely else "MODERATE"
            verdict = f"Tìm thấy {len(amplicons)} sản phẩm, trong đó {len(likely)} sản phẩm khớp tốt đầu 3'. Hãy chọn gen đích để phân biệt sản phẩm đúng và sản phẩm phụ."
    elif likely_others or not on_target:
        rating = "LOW"
        verdict = (
            f"Có {len(likely_others)} sản phẩm phụ khớp hoàn toàn đầu 3', nguy cơ tạo băng PCR ngoài ý muốn."
            if on_target else f"Mồi không nhân được gen đích {target_gene_id} mà khớp với {len(others)} vị trí ở gen khác."
        )
    elif others or len(on_target) > 1:
        rating = "MODERATE"
        verdict = f"Nhân được gen đích ({len(on_target)} sản phẩm), kèm {len(others)} vị trí phụ có sai khác ở đầu 3', ít khả năng được khuếch đại."
    else:
        rating = "HIGH"
        verdict = f"Chỉ có 1 sản phẩm {on_target[0]['amplicon_size']} bp trên gen đích {on_target[0]['gene_name']} (NST {on_target[0]['chromosome']}), không thấy sản phẩm phụ."

    if truncated:
        rating = "LOW"
        verdict += " Mồi khớp với quá nhiều vị trí nên danh sách có thể chưa đầy đủ."

    return {
        "status": "success",
        "scope": SCOPE,
        "source": sequence_store.SOURCE_LABEL,
        "total_searched": len(index.genes),
        "forward_primer": forward,
        "reverse_primer": reverse,
        "target_gene_id": target_gene_id,
        "specificity_rating": rating,
        "summary_verdict": verdict + scope_note,
        "total_amplicons": len(amplicons),
        "on_target_count": len(on_target),
        "off_target_count": len(others),
        "amplicons": amplicons[:50],
    }
