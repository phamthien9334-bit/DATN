"""Run from backend/: python -m unittest discover tests"""

import os
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from services import news_service


def record(record_id, title, source="MED", published="2026-12-01", **extra):
    return {"id": record_id, "source": source, "title": title, "firstPublicationDate": published, **extra}


class ParseTests(unittest.TestCase):
    def test_markup_is_removed_and_fields_are_mapped(self):
        [article] = news_service.parse_articles([record(
            "1", "Mosaic virus in &lt;i&gt;Manihot esculenta&lt;/i&gt;.", doi="10.1/x", isOpenAccess="Y",
            abstractText="<title>Abstract</title> <p>Found at p < 0.05 in <i>leaves</i>.</p>",
        )])
        self.assertEqual(article["title"], "Mosaic virus in Manihot esculenta")
        self.assertEqual(article["summary"], "Found at p < 0.05 in leaves.")
        self.assertEqual(article["url"], "https://doi.org/10.1/x")
        self.assertEqual(article["topic"], "disease")
        self.assertTrue(article["open_access"])

    def test_journal_version_replaces_preprint_and_notices_are_skipped(self):
        articles = news_service.parse_articles([
            record("P", "Cassava yield", source="PPR", published="2026-12-05"),
            record("J", "Cassava yield.", published="2026-11-01"),
            record("C", "Correction: Cassava yield"),
            record("N", "Cassava starch film", published="2026-12-03"),
        ])
        self.assertEqual([a["id"] for a in articles], ["MED:N", "MED:J"])


def item(title, domain="vov.vn", outlet="VOV", date="Thu, 24 Dec 2026 20:00:00 GMT"):
    return (f'<item><title>{title} - {outlet}</title><link>https://news.google.com/{len(title)}</link>'
            f'<pubDate>{date}</pubDate><source url="https://{domain}">{outlet}</source></item>')


class DomesticTests(unittest.TestCase):
    def test_only_cassava_sector_news_from_trusted_outlets_is_kept(self):
        feed = "<rss><channel>" + "".join((
            item("Quyết định phê duyệt đề án ngành sắn"),
            item("Giá khoai mì tăng", domain="kinhte.congthuong.vn"),
            item("Giá sắn hôm nay", domain="vietnam.vn"),
            item("Giá sắn dây tăng"),
            item("Giá khoáng sản tăng"),
            item("Người tiểu đường ăn khoai mì"),
        )) + "</channel></rss>"
        articles = news_service.parse_domestic([feed, feed])
        self.assertEqual(
            sorted((a["title"], a["topic"]) for a in articles),
            [("Giá khoai mì tăng", "market"), ("Quyết định phê duyệt đề án ngành sắn", "policy")],
        )
        self.assertEqual(articles[0]["published"], "2026-12-25")  # Vietnam time


class MergeTests(unittest.TestCase):
    def test_earlier_articles_are_kept_until_they_expire(self):
        def article(title, published):
            return {"title": title, "published": published}

        today = news_service.date.today().isoformat()
        merged = news_service._merge_domestic(
            [article("Giá sắn", today)],
            [article("Giá sắn!", today), article("Đề án sắn", today), article("Tin cũ", "2000-01-01")],
        )
        self.assertEqual([a["title"] for a in merged], ["Giá sắn", "Đề án sắn"])


class RefreshTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for patcher in (
            patch.object(news_service, "CACHE_PATH", os.path.join(folder.name, "news.json")),
            patch.dict(news_service._state, {"data": None, "retry_at": 0.0}),
            patch.object(news_service, "_download_domestic", return_value=([], True)),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_result_is_cached_and_shared_through_the_file(self):
        with patch.object(news_service, "_download", return_value=[{"id": "1"}]) as download:
            news_service.get_latest()
            news_service._state["data"] = None  # another worker
            self.assertEqual(news_service.get_latest()["articles"], [{"id": "1"}])
        download.assert_called_once()

    def _save_old(self):
        old = {"updated_at": int(time.time()) - news_service.REFRESH_SECONDS - 1, "articles": [{"id": "old"}]}
        news_service._save(old)
        return old

    def _wait_for_refresh(self):
        self.assertTrue(news_service._refreshing.acquire(timeout=5))
        news_service._refreshing.release()

    def test_old_articles_are_served_while_new_ones_load(self):
        old = self._save_old()
        answered = threading.Event()

        def slow_download():
            answered.wait(5)
            return [{"id": "new"}]

        with patch.object(news_service, "_download", side_effect=slow_download):
            self.assertEqual(news_service.get_latest(), old)
            answered.set()
            self._wait_for_refresh()
        self.assertEqual(news_service.get_latest()["articles"], [{"id": "new"}])
        self.assertNotEqual(news_service._read_saved(), old)

    def test_old_articles_survive_a_failed_refresh(self):
        old = self._save_old()
        with patch.object(news_service, "_download", side_effect=requests.ConnectionError) as download:
            self.assertEqual(news_service.get_latest(), old)
            self._wait_for_refresh()
            self.assertEqual(news_service.get_latest(), old)
        download.assert_called_once()

    def test_error_when_nothing_is_available(self):
        with patch.object(news_service, "_download", side_effect=requests.Timeout):
            with self.assertRaises(news_service.NewsUnavailableError):
                news_service.get_latest()


if __name__ == "__main__":
    unittest.main()
