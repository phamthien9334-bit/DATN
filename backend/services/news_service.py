"""Latest cassava research, read from the open Europe PMC index."""

import html
import json
import logging
import os
import re
import threading
import time
from datetime import date, timedelta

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
    return bool(data) and time.time() - data["updated_at"] < REFRESH_SECONDS


def _refresh() -> None:
    try:
        data = {"updated_at": int(time.time()), "articles": _download()}
    except (requests.RequestException, ValueError, KeyError, TypeError) as error:
        logger.warning("Research news refresh failed: %s: %s", type(error).__name__, error)
        _state["retry_at"] = time.time() + RETRY_SECONDS
        return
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
