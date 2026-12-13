import re
from Bio.Seq import Seq
from Bio.SeqUtils import gc_fraction
from Bio.SeqUtils import MeltingTemp as mt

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
    
    candidates = []
    
    # Find all valid forward primers
    fw_candidates = []
    for i in range(len(sequence) - product_min_size):
        for l in range(primer_min_size, primer_max_size + 1):
            if i + l > len(sequence):
                break
            fw = sequence[i:i+l]
            gc = calculate_gc(fw)
            
            if primer_min_gc <= gc <= primer_max_gc:
                tm = calculate_tm(fw)
                if primer_min_tm <= tm <= primer_max_tm:
                    if check_gc_clamp(fw):
                        hairpin = has_hairpin(fw)
                        self_dimer = has_dimer(fw, fw)
                        
                        fw_candidates.append({
                            'seq': fw,
                            'pos': i,
                            'len': l,
                            'gc': gc,
                            'tm': tm,
                            'hairpin': hairpin,
                            'self_dimer': self_dimer
                        })
                        
    # For each forward primer, find compatible reverse primers
    for fw in fw_candidates:
        min_rv_start = fw['pos'] + product_min_size
        max_rv_start = min(fw['pos'] + product_max_size, len(sequence))
        
        for j in range(min_rv_start, max_rv_start):
            for l in range(primer_min_size, primer_max_size + 1):
                if j - l < fw['pos'] + fw['len']: # Overlap check
                    continue
                    
                rv_raw = sequence[j-l:j]
                rv = str(Seq(rv_raw).reverse_complement())
                
                gc = calculate_gc(rv)
                if primer_min_gc <= gc <= primer_max_gc:
                    tm = calculate_tm(rv)
                    if primer_min_tm <= tm <= primer_max_tm:
                        if check_gc_clamp(rv):
                            tm_diff = abs(fw['tm'] - tm)
                            if tm_diff <= max_tm_diff:
                                hairpin = has_hairpin(rv)
                                self_dimer = has_dimer(rv, rv)
                                cross_dimer = has_dimer(fw['seq'], rv)
                                
                                # Scoring system
                                penalty = 0.0
                                penalty += abs(fw['tm'] - primer_opt_tm)
                                penalty += abs(tm - primer_opt_tm)
                                penalty += abs(fw['len'] - primer_opt_size)
                                penalty += abs(l - primer_opt_size)
                                penalty += tm_diff * 2
                                
                                # Heavy penalties for structural issues
                                if fw['hairpin']: penalty += 20
                                if hairpin: penalty += 20
                                if fw['self_dimer']: penalty += 30
                                if self_dimer: penalty += 30
                                if cross_dimer: penalty += 50
                                
                                candidates.append({
                                    'forward': fw['seq'],
                                    'fw_tm': fw['tm'],
                                    'fw_gc': fw['gc'],
                                    'fw_pos': fw['pos'],
                                    'fw_hairpin': fw['hairpin'],
                                    'fw_dimer': fw['self_dimer'],
                                    'reverse': rv,
                                    'rv_tm': tm,
                                    'rv_gc': gc,
                                    'rv_pos': j,
                                    'rv_hairpin': hairpin,
                                    'rv_dimer': self_dimer,
                                    'cross_dimer': cross_dimer,
                                    'product_size': j - fw['pos'],
                                    'penalty': penalty
                                })
                                
        if len(candidates) > 5000:
            break # Prevent OOM or huge loops, we sort anyway
            
    # Sort by penalty
    candidates.sort(key=lambda x: x['penalty'])
    
    # Return top 20
    return candidates[:20]
