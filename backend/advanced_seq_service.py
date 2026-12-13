from Bio.SeqUtils.ProtParam import ProteinAnalysis
from Bio.SeqUtils import gc_fraction, molecular_weight, MeltingTemp
from Bio.Seq import Seq
import logging
import re

logger = logging.getLogger(__name__)

# Biopython raises these for ambiguous/invalid residues or empty input.
_BIO_ERRORS = (ValueError, KeyError, ZeroDivisionError)


def _safe_metric(label, compute, default):
    try:
        return compute()
    except _BIO_ERRORS as error:
        logger.debug("Sequence metric %s unavailable: %s", label, error)
        return default

def analyze_sequence(sequence: str, gene_id: str, header: str):
    """
    Advanced analysis of a biological sequence.
    Detects if it's DNA/RNA or Protein and calculates appropriate metrics.
    """
    # Clean sequence
    sequence = sequence.replace(" ", "").replace("\r", "").replace("\n", "").upper()
    sequence = re.sub(r'[^A-Z]', '', sequence)
    
    if not sequence or len(sequence) < 3:
        return _empty_result(gene_id, header)
        
    # Heuristics to detect protein: contains letters not in standard ATGCUN
    is_protein = bool(re.search(r'[^ATGCUN]', sequence))
    
    if is_protein:
        return _analyze_protein(sequence, gene_id, header)
    else:
        return _analyze_dna(sequence, gene_id, header)


def _empty_result(gene_id, header):
    return {
        "gene_id": gene_id,
        "header": header,
        "sequence": "N/A",
        "type": "UNKNOWN",
        "length": 0,
        "gc_content": 0.0,
        "gc_skew": 0.0,
        "molecular_weight": 0.0,
        "melting_temp": 0.0,
        "protein": "N/A",
        "protein_length": 0,
        "counts": {"A": 0, "T": 0, "G": 0, "C": 0},
        "valid_bases": 0,
        "reverse_complement": "",
        "rna_transcript": "",
        "protein_analysis": None
    }


def _analyze_protein(sequence: str, gene_id: str, header: str):
    # Some non-standard amino acids can cause ProteinAnalysis to fail, filter them or use standard 20
    # X, B, Z, J are ambiguous. We'll strip them for deep analysis or just leave them if Biopython handles it.
    clean_seq = re.sub(r'[^ACDEFGHIKLMNPQRSTVWY]', '', sequence)
    
    analysis = ProteinAnalysis(clean_seq) if len(clean_seq) > 0 else None
    
    mw = 0
    pi = 0
    instability = 0
    gravy = 0
    aromaticity = 0
    sec_struct = (0, 0, 0)
    aa_percent = {}

    if analysis:
        mw = _safe_metric("molecular_weight", analysis.molecular_weight, 0)
        pi = _safe_metric("isoelectric_point", analysis.isoelectric_point, 0)
        instability = _safe_metric("instability_index", analysis.instability_index, 0)
        gravy = _safe_metric("gravy", analysis.gravy, 0)
        aromaticity = _safe_metric("aromaticity", analysis.aromaticity, 0)
        # Helix, Turn, Sheet
        sec_struct = _safe_metric("secondary_structure", analysis.secondary_structure_fraction, (0, 0, 0))
        # Biopython >= 1.85 already reports values as percentages (0-100).
        aa_values = _safe_metric("amino_acids_percent", lambda: analysis.amino_acids_percent, {})
        aa_percent = {k: round(v, 2) for k, v in aa_values.items()}

    # Count raw amino acids for the whole sequence (including ambiguous)
    counts = {}
    for aa in set(sequence):
        counts[aa] = sequence.count(aa)

    return {
        "gene_id": gene_id,
        "header": header,
        "sequence": sequence,
        "type": "PROTEIN",
        "length": len(sequence),
        "protein": sequence,
        "molecular_weight": round(mw, 2),
        "isoelectric_point": round(pi, 2),
        "instability_index": round(instability, 2),
        "gravy": round(gravy, 3),
        "aromaticity": round(aromaticity, 3),
        "secondary_structure": {
            "helix": round(sec_struct[0] * 100, 2),
            "turn": round(sec_struct[1] * 100, 2),
            "sheet": round(sec_struct[2] * 100, 2)
        },
        "aa_percent": aa_percent,
        "counts": counts
    }


def _analyze_dna(sequence: str, gene_id: str, header: str):
    seq_obj = Seq(sequence)
    length = len(seq_obj)
    
    gc_content = gc_fraction(seq_obj) * 100
    
    # GC Skew = (G-C)/(G+C)
    g_count = sequence.count("G")
    c_count = sequence.count("C")
    gc_skew = (g_count - c_count) / (g_count + c_count) if (g_count + c_count) > 0 else 0
    
    # Molecular weight
    mw = _safe_metric("dna_molecular_weight", lambda: molecular_weight(seq_obj), 0)

    # Melting Temp (approximate using Wallace rule for short, GC fraction for long)
    tm = _safe_metric("melting_temp", lambda: MeltingTemp.Tm_GC(seq_obj), 0)

    # Basic translation (Frame 1)
    pad_len = length - (length % 3)
    protein = str(seq_obj[:pad_len].translate())
    
    counts = {
        "A": sequence.count("A"),
        "T": sequence.count("T"),
        "G": g_count,
        "C": c_count,
        "U": sequence.count("U"),
        "N": sequence.count("N")
    }
    # Clean counts of 0
    counts = {k: v for k, v in counts.items() if v > 0}

    valid_bases = counts.get("A", 0) + counts.get("T", 0) + counts.get("G", 0) + counts.get("C", 0)
    
    # Try reverse complement, fallback to empty if ambiguous
    rev_comp = _safe_metric("reverse_complement", lambda: str(seq_obj.reverse_complement()), "")
        
    rna_transcript = sequence.replace('T', 'U')

    # Advanced Protein Analysis on the translated sequence
    prot_analysis = _analyze_protein(protein, gene_id, header)

    return {
        "gene_id": gene_id,
        "header": header,
        "sequence": sequence,
        "type": "DNA",
        "length": length,
        "valid_bases": valid_bases,
        "gc_content": round(gc_content, 2),
        "gc_skew": round(gc_skew, 3),
        "melting_temp": round(tm, 1),
        "molecular_weight": round(mw, 2),
        "protein": protein,
        "reverse_complement": rev_comp,
        "rna_transcript": rna_transcript,
        "counts": counts,
        # We also pass back the protein analysis for the first frame
        "translated_protein_stats": prot_analysis
    }
