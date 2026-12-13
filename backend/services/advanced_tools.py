from thefuzz import fuzz
from services import gene_cache
def get_database_stats():
    """Return statistics from the local cache to be displayed on the dashboard."""
    return gene_cache.get_stats()

def local_blast(query_sequence: str, threshold: int = 40):
    """
    Perform a basic sequence alignment search against the cached FASTA sequences.
    This simulates a BLAST search using simple fuzzy matching for the prototype.
    """
    cached_genes = gene_cache.get_all_cached_genes()
    
    if not cached_genes:
        return {"matches": [], "message": "No genes in local database to BLAST against."}
        
    query_clean = query_sequence.upper().replace("\n", "").replace(" ", "").strip()
    
    results = []
    for gene in cached_genes:
        if not gene.get('fasta'):
            continue
            
        target_seq = gene['fasta'].split('\n', 1)[-1].upper().replace("\n", "")
        
        # In a real app we'd use Biopython pairwise2 or a real BLAST wrapper
        # Here we use partial_ratio to see if the query is a substring/similar to a part of the target
        score = fuzz.partial_ratio(query_clean, target_seq)
        
        if score >= threshold:
            results.append({
                "uid": gene.get("uid"),
                "name": gene.get("name"),
                "description": gene.get("description"),
                "score": score,
                "e_value": f"{(100 - score) / 100:.2e}" # Fake e-value based on score
            })
            
    # Sort by score descending
    results.sort(key=lambda x: x['score'], reverse=True)
    
    return {
        "matches": results[:20], # Top 20
        "message": f"Found {len(results)} matches in local database."
    }
