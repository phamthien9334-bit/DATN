import re
from bisect import bisect_left, bisect_right
from Bio.Seq import Seq
from Bio.SeqUtils import gc_fraction
from Bio.SeqUtils import MeltingTemp as mt

MAX_WINDOWS = 200
PRIMERS_PER_WINDOW = 4

def has_hairpin(primer_seq: str, min_stem: int = 4, min_loop: int = 3) -> bool:
    """
    Check for potential hairpin formation.
    A hairpin requires a stem (complementary regions) separated by a loop.
    """
    seq_len = len(primer_seq)
    # Iterate over possible stem lengths starting from min_stem
    for stem_len in range(min_stem, seq_len // 2 + 1):
        for i in range(seq_len - 2 * stem_len - min_loop + 1):
            stem1 = primer_seq[i:i + stem_len]
            # Find reverse complement of stem1 in the rest of the sequence
            rc_stem1 = str(Seq(stem1).reverse_complement())
            search_start = i + stem_len + min_loop
            if rc_stem1 in primer_seq[search_start:]:
                return True
    return False

def has_dimer(seq1: str, seq2: str, min_match: int = 4) -> bool:
    """
    Check for potential dimers (homodimer if seq1 == seq2, heterodimer otherwise).
    Checks if there's a complementary region of at least `min_match` bases.
    Particularly checks for 3' end complementarity which is fatal for PCR.
    """
    rc_seq2 = str(Seq(seq2).reverse_complement())
    
    # Check all possible overlaps of length >= min_match
    for i in range(len(seq1) - min_match + 1):
        kmer = seq1[i:i + min_match]
        if kmer in rc_seq2:
            return True
            
    return False

def check_gc_clamp(primer_seq: str) -> bool:
    """
    Check if the 3' end (last 5 bases) has 1 to 3 G/Cs.
    Too many G/Cs at 3' end can cause non-specific binding.
    """
    end = primer_seq[-5:]
    gc_count = end.count('G') + end.count('C')
    return 1 <= gc_count <= 3

def calculate_tm(primer_seq: str) -> float:
    """
    Calculate Tm using Nearest Neighbor thermodynamics.
    """
    # mt.Tm_NN uses nearest neighbor method, very accurate
    try:
        return mt.Tm_NN(primer_seq)
    except (ValueError, KeyError):
        # Nearest-neighbor tables reject ambiguous bases such as N
        return mt.Tm_Wallace(primer_seq)

def calculate_gc(primer_seq: str) -> float:
    return gc_fraction(primer_seq) * 100.0

def design_primers(
    sequence: str,
    product_min_size: int,
    product_max_size: int,
    primer_min_size: int,
    primer_max_size: int,
    primer_opt_size: int,
    primer_min_tm: float,
    primer_max_tm: float,
    primer_opt_tm: float,
    primer_min_gc: float,
    primer_max_gc: float,
    max_tm_diff: float
):
    sequence = sequence.upper()
    sequence = re.sub(r'[^ATCG]', '', sequence)
    
    if len(sequence) < product_min_size:
        return []

    def own_penalty(primer: dict) -> float:
        penalty = abs(primer['tm'] - primer_opt_tm) + abs(primer['len'] - primer_opt_size)
        if primer['hairpin']:
            penalty += 20
        if primer['self_dimer']:
            penalty += 30
        return penalty

    def best_primers(strand: str) -> list:
        """Best few primers in every window, so the whole template is covered."""
        windows = {}
        window_size = max(25, len(strand) // MAX_WINDOWS)
        for start in range(len(strand) - primer_min_size + 1):
            for length in range(primer_min_size, primer_max_size + 1):
                if start + length > len(strand):
                    break
                seq = strand[start:start + length]
                gc = calculate_gc(seq)
                if not primer_min_gc <= gc <= primer_max_gc or not check_gc_clamp(seq):
                    continue
                tm = calculate_tm(seq)
                if not primer_min_tm <= tm <= primer_max_tm:
                    continue
                windows.setdefault(start // window_size, []).append(
                    {'seq': seq, 'pos': start, 'len': length, 'gc': gc, 'tm': tm}
                )
        kept = []
        for found in windows.values():
            # Structure checks are slow: run them on the best of each window only.
            found.sort(key=lambda x: abs(x['tm'] - primer_opt_tm) + abs(x['len'] - primer_opt_size))
            for primer in found[:PRIMERS_PER_WINDOW * 3]:
                primer['hairpin'] = has_hairpin(primer['seq'])
                primer['self_dimer'] = has_dimer(primer['seq'], primer['seq'])
                primer['penalty'] = own_penalty(primer)
            kept += sorted(found[:PRIMERS_PER_WINDOW * 3], key=lambda x: x['penalty'])[:PRIMERS_PER_WINDOW]
        return kept

    forwards = best_primers(sequence)
    reverses = best_primers(str(Seq(sequence).reverse_complement()))
    for rv in reverses:
        rv['end'] = len(sequence) - rv['pos']
    reverses.sort(key=lambda x: x['end'])
    ends = [rv['end'] for rv in reverses]

    pairs = []
    for fw in forwards:
        first = bisect_left(ends, fw['pos'] + product_min_size)
        last = bisect_right(ends, fw['pos'] + product_max_size)
        for rv in reverses[first:last]:
            tm_diff = abs(fw['tm'] - rv['tm'])
            if tm_diff <= max_tm_diff and rv['end'] - rv['len'] >= fw['pos'] + fw['len']:
                pairs.append((fw['penalty'] + rv['penalty'] + tm_diff * 2, fw, rv))
    pairs.sort(key=lambda x: x[0])

    candidates = []
    for penalty, fw, rv in pairs[:2000]:
        cross_dimer = has_dimer(fw['seq'], rv['seq'])
        candidates.append({
            'forward': fw['seq'],
            'fw_tm': fw['tm'],
            'fw_gc': fw['gc'],
            'fw_pos': fw['pos'],
            'fw_hairpin': fw['hairpin'],
            'fw_dimer': fw['self_dimer'],
            'reverse': rv['seq'],
            'rv_tm': rv['tm'],
            'rv_gc': rv['gc'],
            'rv_pos': rv['end'],
            'rv_hairpin': rv['hairpin'],
            'rv_dimer': rv['self_dimer'],
            'cross_dimer': cross_dimer,
            'product_size': rv['end'] - fw['pos'],
            'penalty': penalty + (50 if cross_dimer else 0)
        })
    candidates.sort(key=lambda x: x['penalty'])

    # Skip pairs that are only a small shift of a better one.
    chosen = []
    for pair in candidates:
        if all(
            abs(pair['fw_pos'] - other['fw_pos']) > 10 or abs(pair['rv_pos'] - other['rv_pos']) > 10
            for other in chosen
        ):
            chosen.append(pair)
            if len(chosen) == 20:
                break
    return chosen
