"""Run from backend/: python -m unittest discover tests"""

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.routers import genes, workspace

PRIMER_SETTINGS = {
    "productMinSize": 100, "productMaxSize": 300,
    "primerMinSize": 18, "primerMaxSize": 24, "primerOptSize": 20,
    "primerMinTm": 55, "primerMaxTm": 65, "primerOptTm": 60,
    "primerMinGC": 40, "primerMaxGC": 60, "maxTmDiff": 5,
}


class ToolLimitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app = FastAPI()
        app.include_router(genes.router)
        app.include_router(workspace.router)
        cls.client = TestClient(app)

    def setUp(self):
        genes._tool_runs.clear()
        workspace._bulk_downloads.clear()

    def design(self, sequence, **settings):
        return self.client.post("/api/genes/primer-design", json={"sequence": sequence, **PRIMER_SETTINGS, **settings})

    def test_long_template_is_refused_before_any_work(self):
        with patch.object(genes.primer_designer, "design_primers") as design:
            response = self.design("ACGT" * 5001)
        self.assertEqual(response.status_code, 413)
        design.assert_not_called()

    def test_out_of_range_settings_are_refused(self):
        with patch.object(genes.primer_designer, "design_primers") as design:
            self.assertEqual(self.design("ACGT" * 100, primerMinSize=5).status_code, 422)
            self.assertEqual(self.design("ACGT" * 100, primerMinSize=15, primerMaxSize=35).status_code, 422)
            self.assertEqual(self.design("ACGT" * 100, productMinSize=400, productMaxSize=300).status_code, 422)
        design.assert_not_called()

    def test_tool_runs_are_limited_per_visitor(self):
        with patch.object(genes.primer_designer, "design_primers", return_value=[]):
            statuses = [self.design("ACGT" * 100).status_code for _ in range(genes._tool_runs.limit + 1)]
        self.assertEqual(statuses, [200] * genes._tool_runs.limit + [429])

    def test_bulk_download_is_limited_per_visitor(self):
        with patch.object(workspace.ncbi_service, "get_fasta", return_value={"fasta": ">x\nACGT"}):
            statuses = [
                self.client.post("/api/workspace/bulk-fasta", json={"gene_ids": ["1"]}).status_code
                for _ in range(workspace._bulk_downloads.limit + 1)
            ]
        self.assertEqual(statuses, [200] * workspace._bulk_downloads.limit + [429])


if __name__ == "__main__":
    unittest.main()
