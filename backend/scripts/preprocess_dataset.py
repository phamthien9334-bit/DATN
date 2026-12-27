import csv
import os
import re

def preprocess_genes():
    base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    input_file = os.path.join(base_dir, "data", "cassava_all_genes.csv")
    output_file = os.path.join(base_dir, "data", "cassava_all_genes_cleaned.csv")
    
    if not os.path.exists(input_file):
        print(f"Error: {input_file} not found.")
        return
        
    print("Starting preprocessing...")
    
    # Dictionary for basic biological terms translation
    translation_dict = {
        r"\bchloroplast\b": "lục lạp",
        r"\bchloroplastic\b": "thuộc lục lạp",
        r"\bmitochondrial\b": "thuộc ty thể",
        r"\bmitochondrion\b": "ty thể",
        r"\bprotein\b": "protein",
        r"\bsubunit\b": "tiểu đơn vị",
        r"\bkinase\b": "enzyme kinase",
        r"\bribosomal\b": "thuộc ribosome",
        r"\bsynthase\b": "enzyme tổng hợp (synthase)",
        r"\btransporter\b": "protein vận chuyển",
        r"\breceptor\b": "thụ thể",
        r"\bcytochrome\b": "cytochrome",
        r"\bphotosystem\b": "hệ quang hợp",
        r"\bdehydrogenase\b": "enzyme dehydrogenase",
        r"\bcarboxylase\b": "enzyme carboxylase",
        r"\bhypothetical\b": "giả định",
        r"\buncharacterized\b": "chưa xác định đặc tính",
        r"\bputative\b": "được cho là",
        r"\bdomain\b": "vùng (domain)",
        r"\bfactor\b": "yếu tố",
        r"\bbinding\b": "liên kết",
        r"\bmembrane\b": "màng",
        r"\bhydrolase\b": "enzyme thủy phân",
        r"\btransferase\b": "enzyme transferase",
        r"\boxidoreductase\b": "enzyme oxidoreductase"
    }

    seen_ids = set()
    cleaned_rows = []
    
    total_rows = 0
    duplicates = 0
    missing_names = 0
    missing_desc = 0
    missing_chrom = 0

    with open(input_file, mode="r", encoding="utf-8") as infile:
        reader = csv.DictReader(infile)
        fieldnames = reader.fieldnames
        
        for row in reader:
            total_rows += 1
            gene_id = row.get("Gene ID", "").strip()
            
            if not gene_id or gene_id in seen_ids:
                if gene_id: duplicates += 1
                continue
                
            seen_ids.add(gene_id)
            
            name = row.get("Name", "").strip()
            desc = row.get("Description", "").strip()
            chrom = row.get("Chromosome", "").strip()
            
            # Handle missing values
            if not name or name.lower() in ['none', 'null', '']:
                name = f"LOC{gene_id}"
                missing_names += 1
                
            if not chrom or chrom.lower() in ['none', 'null', '']:
                chrom = "Unplaced"
                missing_chrom += 1
                
            if not desc or desc.lower() in ['none', 'null', '']:
                desc = "Hypothetical protein"
                missing_desc += 1
                
            # Translate/Enhance Description
            desc_vi = desc
            for eng, vi in translation_dict.items():
                desc_vi = re.sub(eng, f"{vi}", desc_vi, flags=re.IGNORECASE)
                
            if desc_vi != desc:
                # If there are changes, append the original in brackets to keep it bilingual
                final_desc = f"{desc_vi} ({desc})"
            else:
                final_desc = desc
                
            cleaned_rows.append({
                "Gene ID": gene_id,
                "Name": name,
                "Description": final_desc,
                "Chromosome": chrom
            })
            
    # Write the cleaned data to a new CSV
    with open(output_file, mode="w", encoding="utf-8", newline="") as outfile:
        writer = csv.DictWriter(outfile, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(cleaned_rows)
        
    print("\n--- Preprocessing Results ---")
    print(f"Total rows processed: {total_rows}")
    print(f"Valid unique genes extracted: {len(cleaned_rows)}")
    print(f"Duplicates removed: {duplicates}")
    print(f"Missing names fixed: {missing_names}")
    print(f"Missing descriptions fixed: {missing_desc}")
    print(f"Missing chromosomes fixed: {missing_chrom}")
    print(f"Cleaned dataset saved to: {output_file}")

if __name__ == "__main__":
    preprocess_genes()
