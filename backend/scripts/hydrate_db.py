import sqlite3
import json
import urllib.request
import time
import os
import sys

# Add current dir to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from services import gene_cache
NCBI_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
# Using a realistic User-Agent
HEADERS = {'User-Agent': 'CassavaHub/2.0'}

def hydrate():
    print("Connecting to local database...")
    conn = sqlite3.connect(gene_cache.DB_PATH)
    cursor = conn.cursor()
    
    # Get all UIDs
    cursor.execute('SELECT uid FROM gene_summary_cache')
    rows = cursor.fetchall()
    all_uids = [str(r[0]) for r in rows if str(r[0]).isdigit()] # Only numeric NCBI UIDs can be fetched this way
    
    total = len(all_uids)
    print(f"Found {total} numeric UIDs to hydrate.")
    
    batch_size = 200 # NCBI supports up to 200-300 per esummary request
    
    for i in range(0, total, batch_size):
        batch = all_uids[i:i+batch_size]
        print(f"Hydrating batch {i//batch_size + 1}/{(total + batch_size - 1)//batch_size} ({i+1} to {i+len(batch)})...")
        
        ids_str = ",".join(batch)
        url = f"{NCBI_BASE}/esummary.fcgi?db=gene&id={ids_str}&retmode=json"
        
        req = urllib.request.Request(url, headers=HEADERS)
        
        max_retries = 3
        success = False
        for attempt in range(max_retries):
            try:
                with urllib.request.urlopen(req, timeout=15) as response:
                    data = json.loads(response.read().decode('utf-8'))
                
                result = data.get("result", {})
                
                records_to_update = []
                for uid in batch:
                    gene_info = result.get(uid, {})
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
                        "ncbi_url": f"https://www.ncbi.nlm.nih.gov/gene/{uid}",
                    }
                    
                    records_to_update.append((json.dumps(gene_obj), uid))
                
                if records_to_update:
                    cursor.executemany('''
                        UPDATE gene_summary_cache 
                        SET data_json = ?, timestamp = CURRENT_TIMESTAMP
                        WHERE uid = ?
                    ''', records_to_update)
                    conn.commit()
                
                success = True
                break
            except (OSError, ValueError, sqlite3.Error) as e:
                # OSError covers urllib network errors; ValueError covers bad JSON.
                print(f"Error fetching batch: {e}. Retrying in 2 seconds...")
                time.sleep(2)
                
        if not success:
            print(f"Failed to hydrate batch {i//batch_size + 1} after {max_retries} retries. Skipping.")
            
        time.sleep(0.35) # Rate limiting
        
    conn.close()
    print("Hydration complete!")

if __name__ == "__main__":
    hydrate()
