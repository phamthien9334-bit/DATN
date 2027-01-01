"""Latest cassava news: research from Europe PMC, Vietnamese news from Google News."""

import html
import json
import logging
import os
import re
import threading
import time
import unicodedata
from datetime import date, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse
from xml.etree import ElementTree

import requests

from services import gene_cache

logger = logging.getLogger(__name__)

SEARCH_URL = "https://www.ebi.ac.uk/europepmc/webservices/rest/search"
CACHE_PATH = os.getenv("NEWS_CACHE_PATH") or os.path.join(
    os.path.dirname(os.path.abspath(gene_cache.DB_PATH)), "research_news.json"
)
REFRESH_SECONDS = 12 * 3600
RETRY_SECONDS = 600
REQUEST_TIMEOUT = 20
LOOKBACK_DAYS = 365
MAX_ARTICLES = 100
SUMMARY_LENGTH = 320

# The first topic whose words appear in the title wins.
_TOPICS = (
    ("disease", r"disease|virus|viral|mosaic|brown streak|blight|whitefl|bemisia|mealybug|phenacoccus|pathogen|pest|fung|xanthomonas|\brot\b|phytoplasma|rhizocton|aspergill|nematode|\bmites?\b"),
    ("genetics", r"\bgen(e|es|ome|omes|omic|omics|etic|etics|otype|otypes)\b|genome|transcript|breeding|mutagen|crispr|molecular|\bqtl|association mapping|multi-omics|protein famil|synthase|transgenic"),
    ("processing", r"starch|flour|food|film|packag|coating|silage|feed|\bdiets?\b|ethanol|biofuel|peel|wastewater|waste|valori[sz]|by-?product|bagasse|residue|ferment|polymer|amylo|cyanid|nutri"),
    ("farming", r"farm|propagation|seed system|yield|soil|cultivat|cropping|agronom|variet|drought|climat|fertili|harvest|smallholder|photosynth|field|weed|irrigat"),
)
_NOTICE = re.compile(r"^(correction|corrigendum|erratum|retraction|retracted|expression of concern)\b", re.I)

DOMESTIC_URL = "https://news.google.com/rss/search"
_DOMESTIC_QUERIES = (
    '"cây sắn" OR "ngành sắn" OR "tinh bột sắn" OR "khoai mì" when:1y',
    '"xuất khẩu sắn" OR "giá sắn" OR "khảm lá sắn" OR "giống sắn" OR "vùng nguyên liệu sắn" when:1y',
)
# Government portals and licensed newspapers. Anything else is left out.
TRUSTED_DOMAINS = (
    "gov.vn", "chinhphu.vn", "dangcongsan.vn", "nhandan.vn", "vietnamplus.vn", "vov.vn", "vtv.vn",
    "nongnghiepmoitruong.vn", "congthuong.vn", "tapchicongthuong.vn", "vjst.vn", "vneconomy.vn",
    "baodautu.vn", "vnexpress.net", "tuoitre.vn", "thanhnien.vn", "sggp.org.vn", "dantri.com.vn",
    "laodong.vn", "danviet.vn", "tienphong.vn", "daidoanket.vn", "baophapluat.vn", "suckhoedoisong.vn",
    "giaoduc.net.vn", "luatvietnam.vn", "baotayninh.vn", "baosonla.vn", "baothanhhoa.vn",
    "baonghean.vn", "baoquangtri.vn",
)
_CASSAVA_VI = re.compile(r"khoai mì|\bsắn\b(?! dây)")
_OFF_TOPIC_VI = re.compile(r"tiểu đường|ngộ độc|giảm cân|món ngon|cách nấu|bánh")
# A title that matches none of these is not sector news and is dropped.
_DOMESTIC_TOPICS = (
    ("policy", r"quyết định|thông tư|nghị định|nghị quyết|quy chuẩn|tiêu chuẩn|quy định|đề án|chính sách|chiến lược|kế hoạch|quy hoạch|định hướng|đến năm 20\d\d|đến 20\d\d|chỉ tiêu"),
    ("disease", r"khảm|bệnh|rệp|sâu |dịch hại|chổi rồng"),
    ("market", r"giá|xuất khẩu|nhập khẩu|thị trường|usd|thu mua|kim ngạch|tỷ đồng"),
    ("processing", r"chế biến|nhà máy|tinh bột|ethanol|nhiên liệu"),
    ("farming", r"trồng|giống|năng suất|vụ |vùng nguyên liệu|canh tác|thu hoạch|diện tích|nông dân"),
)

_lock = threading.Lock()
_refreshing = threading.Lock()
_state = {"data": None, "retry_at": 0.0}


class NewsUnavailableError(Exception):
    """Neither Europe PMC nor a saved copy can provide the articles."""


def _plain_text(value: str) -> str:
    text = html.unescape(value or "")
    text = re.sub(r"<(title|h\d)>\s*abstract\s*</\1>", " ", text, flags=re.I)
    text = re.sub(r"</(title|h\d)>", ": ", text, flags=re.I)
    text = re.sub(r"</(p|div|li)>", " ", text, flags=re.I)
    text = re.sub(r"</?[a-zA-Z][^>]*>", "", text)
    return " ".join(text.split())


def _shorten(text: str) -> str:
    if len(text) <= SUMMARY_LENGTH:
        return text
    return text[:SUMMARY_LENGTH].rsplit(" ", 1)[0].rstrip(",.:;") + "…"


def _topic(title: str) -> str:
    for name, pattern in _TOPICS:
        if re.search(pattern, title, re.I):
            return name
    return "other"


def _to_article(record: dict) -> dict | None:
    title = _plain_text(record.get("title", "")).rstrip(".")
    published = record.get("firstPublicationDate")
    if not title or not published or _NOTICE.match(title):
        return None

    source, record_id, doi = record.get("source"), record.get("id"), record.get("doi")
    journal = (record.get("journalInfo") or {}).get("journal", {}).get("title")
    publisher = (record.get("bookOrReportDetails") or {}).get("publisher")
    return {
        "id": f"{source}:{record_id}",
        "title": title,
        "summary": _shorten(_plain_text(record.get("abstractText", ""))),
        "authors": record.get("authorString", "").rstrip("."),
        "journal": html.unescape(journal or publisher or ""),
        "published": published,
        "topic": _topic(title),
        "open_access": record.get("isOpenAccess") == "Y",
        "preprint": source == "PPR",
        "url": f"https://doi.org/{doi}" if doi else f"https://europepmc.org/article/{source}/{record_id}",
    }


def parse_articles(records: list) -> list:
    """Newest first. A preprint is dropped once its journal version is listed."""
    by_title = {}
    for article in filter(None, map(_to_article, records)):
        key = re.sub(r"\W+", "", article["title"].lower())
        known = by_title.get(key)
        if known is None or (known["preprint"] and not article["preprint"]):
            by_title[key] = article
    return sorted(by_title.values(), key=lambda article: article["published"], reverse=True)


def _download() -> list:
    today = date.today()
    query = (
        '(TITLE:cassava OR TITLE:"Manihot esculenta") '
        f"AND FIRST_PDATE:[{today - timedelta(days=LOOKBACK_DAYS)} TO {today}] sort_date:y"
    )
    response = requests.get(
        SEARCH_URL,
        params={"query": query, "format": "json", "resultType": "core", "pageSize": MAX_ARTICLES},
        timeout=REQUEST_TIMEOUT,
    )
    response.raise_for_status()
    articles = parse_articles(response.json()["resultList"]["result"])
    if not articles:
        raise ValueError("Europe PMC returned no articles")
    return articles


def parse_domestic(feeds: list) -> list:
    """Sector news about cassava from trusted Vietnamese outlets, newest first."""
    by_title = {}
    for feed in feeds:
        for item in ElementTree.fromstring(feed).iter("item"):
            source = item.find("source")
            link, published = item.findtext("link"), item.findtext("pubDate")
            if source is None or not link or not published:
                continue
            host = (urlparse(source.get("url", "")).hostname or "").removeprefix("www.")
            if not any(host == domain or host.endswith(f".{domain}") for domain in TRUSTED_DOMAINS):
                continue
            outlet = (source.text or host).strip()
            title = unicodedata.normalize("NFC", item.findtext("title", "")).removesuffix(f" - {outlet}").strip()
            lowered = title.lower()
            if not _CASSAVA_VI.search(lowered) or _OFF_TOPIC_VI.search(lowered):
                continue
            topic = next((name for name, pattern in _DOMESTIC_TOPICS if re.search(pattern, lowered)), None)
            if topic is None:
                continue
            day = parsedate_to_datetime(published).astimezone(timezone(timedelta(hours=7))).date()
            by_title[re.sub(r"\W+", "", lowered)] = {
                "id": item.findtext("guid") or link,
                "title": title,
                "journal": outlet,
                "published": day.isoformat(),
                "topic": topic,
                "lang": "vi",
                "url": link,
            }
    return sorted(by_title.values(), key=lambda article: article["published"], reverse=True)[:MAX_ARTICLES]


def _download_domestic() -> tuple[list, bool]:
    """Return the articles and whether every search answered."""
    feeds, failure = [], None
    for query in _DOMESTIC_QUERIES:
        try:
            response = requests.get(
                DOMESTIC_URL,
                params={"q": query, "hl": "vi", "gl": "VN", "ceid": "VN:vi"},
                headers={"User-Agent": "Mozilla/5.0 (compatible; NewsReader/1.0)"},
                timeout=REQUEST_TIMEOUT,
            )
            response.raise_for_status()
            feeds.append(response.content)
        except requests.RequestException as error:
            failure = error
            logger.warning("A domestic news search failed: %s", type(error).__name__)
    if not feeds:
        raise failure
    articles = parse_domestic(feeds)
    if not articles:
        raise ValueError("Google News returned no trusted articles")
    return articles, failure is None


def _merge_domestic(new: list, old: list) -> list:
    """Keep earlier articles: a search may fail or no longer list them."""
    cutoff = (date.today() - timedelta(days=LOOKBACK_DAYS)).isoformat()
    by_title = {
        re.sub(r"\W+", "", article["title"].lower()): article
        for article in old + new
        if article["published"] >= cutoff
    }
    return sorted(by_title.values(), key=lambda article: article["published"], reverse=True)[:MAX_ARTICLES]


def _read_saved() -> dict | None:
    try:
        with open(CACHE_PATH, encoding="utf-8") as file:
            data = json.load(file)
        return data if data["articles"] and data["updated_at"] else None
    except (OSError, ValueError, KeyError, TypeError):
        return None


def _save(data: dict) -> None:
    # Workers share this file, so replace it in one step.
    temporary = f"{CACHE_PATH}.{os.getpid()}.tmp"
    try:
        with open(temporary, "w", encoding="utf-8") as file:
            json.dump(data, file, ensure_ascii=False)
        os.replace(temporary, CACHE_PATH)
    except OSError as error:
        logger.warning("Could not save research news: %s", error)


def _is_fresh(data: dict | None) -> bool:
    if not data or "domestic" not in data:
        return False
    limit = RETRY_SECONDS if data.get("partial") else REFRESH_SECONDS
    return time.time() - data["updated_at"] < limit


def _refresh() -> None:
    try:
        data = {"updated_at": int(time.time()), "articles": _download()}
    except (requests.RequestException, ValueError, KeyError, TypeError) as error:
        logger.warning("Research news refresh failed: %s: %s", type(error).__name__, error)
        _state["retry_at"] = time.time() + RETRY_SECONDS
        return
    previous = (_state["data"] or {}).get("domestic", [])
    try:
        articles, complete = _download_domestic()
        data["domestic"] = _merge_domestic(articles, previous)
        if not complete:
            data["partial"] = True
    except (requests.RequestException, ValueError, ElementTree.ParseError) as error:
        logger.warning("Domestic news refresh failed: %s: %s", type(error).__name__, error)
        if previous:
            data["domestic"], data["partial"] = previous, True
        else:
            _state["retry_at"] = time.time() + RETRY_SECONDS
    _state["data"] = data
    _save(data)


def _refresh_in_background() -> None:
    def run():
        try:
            _refresh()
        finally:
            _refreshing.release()

    if _refreshing.acquire(blocking=False):
        threading.Thread(target=run, name="news-refresh", daemon=True).start()


def get_latest() -> dict:
    """Return recent articles, refreshed twice a day.

    Visitors get the saved list at once while a refresh runs in the background.
    Only the very first request, with nothing saved yet, waits for Europe PMC.
    """
    if _is_fresh(_state["data"]):
        return _state["data"]

    with _lock:
        if not _is_fresh(_state["data"]):
            _state["data"] = _read_saved() or _state["data"]
        if not _is_fresh(_state["data"]) and time.time() >= _state["retry_at"]:
            if _state["data"]:
                _refresh_in_background()
            else:
                _refresh()
        if not _state["data"]:
            raise NewsUnavailableError
        return _state["data"]


def warm_up() -> None:
    """Load the articles at startup so the first visitor does not wait for them."""
    def run():
        try:
            get_latest()
        except NewsUnavailableError:
            logger.warning("No research news available at startup")

    threading.Thread(target=run, name="news-warm-up", daemon=True).start()
