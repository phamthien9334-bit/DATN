"""Run from backend/: python -m unittest discover tests"""

import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.routers import genes
from services import gene_cache, ncbi_service


@patch.object(ncbi_service, "RATE_LIMIT_DELAY", 0)
@patch.object(gene_cache, "set_external_cache", lambda *args: None)
@patch.object(gene_cache, "get_external_cache", lambda *args: None)
class ExternalSourceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app = FastAPI()
        app.include_router(genes.router)
        cls.client = TestClient(app)

    def test_unreachable_source_is_an_error_not_an_empty_result(self):
        with patch.object(ncbi_service, "_ncbi_get", side_effect=requests.ConnectionError), \
                patch.object(ncbi_service.requests, "get", side_effect=requests.ConnectionError):
            for name in ("domains", "literature", "network", "expression"):
                with self.subTest(name):
                    self.assertEqual(self.client.get(f"/api/genes/1/{name}").status_code, 502)

    def test_gene_unknown_to_string_is_an_empty_result(self):
        with patch.object(ncbi_service.requests, "get", return_value=Mock(status_code=404)):
            response = self.client.get("/api/genes/1/network")
        self.assertEqual((response.status_code, response.json()), (200, []))


if __name__ == "__main__":
    unittest.main()
