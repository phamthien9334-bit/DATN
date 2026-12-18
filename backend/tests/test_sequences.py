"""Run from backend/: python -m unittest discover tests"""

import os
import random
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

_TMP = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_TMP.name}/users.db")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from services import blast_service, chat_cache, gene_cache, ncbi_service, sequence_store
from services.primer_designer import design_primers

_random = random.Random(3)
SEQUENCES = {str(n): "".join(_random.choice("ACGT") for _ in range(900)) for n in range(1, 5)}
# Gene 4 carries a copy of part of gene 1.
SEQUENCES["4"] = SEQUENCES["4"][:200] + SEQUENCES["1"][300:700] + SEQUENCES["4"][600:]
INDEX = sequence_store.SequenceIndex([(uid, f"LOC{uid}", "protein", uid, seq) for uid, seq in SEQUENCES.items()])


@patch.object(gene_cache, "resolve_gene_id", lambda uid: {"uid": uid})
@patch.object(gene_cache, "get_gene_summary", lambda uid: None)
@patch.object(sequence_store, "get_index", lambda: INDEX)
class SequenceToolTests(unittest.TestCase):
    def test_search_finds_the_gene_on_both_strands(self):
        query = SEQUENCES["2"][100:300]
        for text, strand in ((query, "Plus/Plus"), (blast_service._rev_comp(query), "Plus/Minus")):
            hit = blast_service.run_nucleotide_blast(text)["hits"][0]
            self.assertEqual((hit["uid"], hit["identity_percent"], hit["subject_start"]), ("2", 100.0, 101))
            self.assertTrue(hit["strand"].startswith(strand))

    def test_search_reports_mismatches(self):
        query = SEQUENCES["3"][:100]
        query = query[:50] + ("A" if query[50] != "A" else "C") + query[51:]
        hit = blast_service.run_nucleotide_blast(query)["hits"][0]
        self.assertEqual((hit["uid"], hit["mismatches"], hit["alignment_length"]), ("3", 1, 100))

    def primers(self, start, stop):
        gene = SEQUENCES["1"]
        return gene[start:start + 20], blast_service._rev_comp(gene[stop - 20:stop])

    def test_single_product_is_specific(self):
        result = blast_service.check_primer_pair_specificity(*self.primers(50, 250), target_gene_id="1")
        self.assertEqual((result["specificity_rating"], result["amplicons"][0]["amplicon_size"]), ("HIGH", 200))

    def test_second_gene_is_reported(self):
        result = blast_service.check_primer_pair_specificity(*self.primers(350, 600), target_gene_id="1")
        self.assertEqual((result["specificity_rating"], result["off_target_count"]), ("LOW", 1))

    def test_product_on_another_gene_is_not_called_the_target(self):
        result = blast_service.check_primer_pair_specificity(*self.primers(50, 250), target_gene_id="2")
        self.assertEqual((result["specificity_rating"], result["on_target_count"]), ("LOW", 0))


class HonestDataTests(unittest.TestCase):
    def test_missing_sequence_is_never_invented(self):
        unavailable = ncbi_service.ExternalSourceError("offline")
        with patch.object(gene_cache, "resolve_gene_id", return_value=None), \
                patch.object(gene_cache, "get_gene_fasta", return_value=None), \
                patch.object(sequence_store, "get_cds", return_value=None), \
                patch.object(ncbi_service, "uniprot_get_fasta", side_effect=unavailable), \
                patch.object(ncbi_service, "ensembl_get_fasta", side_effect=unavailable):
            with self.assertRaises(ncbi_service.SequenceNotFoundError):
                ncbi_service.get_fasta("NO_SUCH_GENE")

    def test_description_returns_the_original_name(self):
        self.assertEqual(
            gene_cache.original_description("enzyme tổng hợp (synthase) 1 (starch synthase (soluble) 1)"),
            "starch synthase (soluble) 1",
        )
        self.assertEqual(gene_cache.original_description("protein X (fragment)"), "protein X (fragment)")

    def test_saved_answers_need_the_same_question(self):
        with patch.object(chat_cache, "DB_PATH", f"{_TMP.name}/qa.db"):
            chat_cache.init_db()
            chat_cache.save_qa("Đặc điểm giống HN1?", "HN1 ...")
            self.assertIsNone(chat_cache.search_qa("Đặc điểm giống HN3?"))
            self.assertEqual(chat_cache.search_qa("đặc điểm  giống hn1")["answer"], "HN1 ...")
            chat_cache.save_qa("KM94?", "KM94 là giống sắn", "vi")
            self.assertIsNone(chat_cache.search_qa("KM94?", "en"))
            self.assertEqual(chat_cache.search_qa("km94", "vi")["answer"], "KM94 là giống sắn")


class PrimerDesignTests(unittest.TestCase):
    def test_whole_template_is_used(self):
        generator = random.Random(5)
        template = "".join(generator.choice("ACGT") for _ in range(3000))
        starts = [p["fw_pos"] for p in design_primers(template, 100, 300, 18, 24, 20, 55, 65, 60, 40, 60, 5)]
        self.assertGreater(max(starts), 1500)


if __name__ == "__main__":
    unittest.main()
