"""Request limits.

With REDIS_URL set, counts live in Redis and are shared by every worker
process, so a limit means the same thing however many workers run. Without
Redis, or while Redis is unreachable, each worker counts in its own memory.
"""

import ipaddress
import logging
import os
import threading
import time
import uuid
from collections import deque

from fastapi import HTTPException, Request, status

logger = logging.getLogger(__name__)

_redis = None
if os.getenv("REDIS_URL"):
    try:
        import redis  # type: ignore

        _redis = redis.from_url(os.getenv("REDIS_URL"), socket_timeout=1, socket_connect_timeout=1)
    except Exception as error:  # pragma: no cover - depends on deployment
        logger.warning("Rate limits fall back to per-worker memory: %s", error)
        _redis = None


def client_ip(request: Request) -> str:
    """Address of the visitor; X-Real-IP is trusted only from a local proxy."""
    peer = request.client.host if request.client else "unknown"
    try:
        behind_proxy = ipaddress.ip_address(peer).is_private
    except ValueError:
        behind_proxy = False
    return request.headers.get("x-real-ip", peer) if behind_proxy else peer


class RateLimit:
    def __init__(self, limit: int, seconds: int, name: str):
        self.limit = limit
        self.seconds = seconds
        self.name = name
        self._events = {}
        self._lock = threading.Lock()

    # --- Redis: one sorted set per key, scored by event time ---

    def _redis_key(self, key: str) -> str:
        return f"ratelimit:{self.name}:{key}"

    def _redis_count(self, key: str, add: bool) -> tuple[int, float]:
        now = time.time()
        rkey = self._redis_key(key)
        pipe = _redis.pipeline()
        pipe.zremrangebyscore(rkey, 0, now - self.seconds)
        if add:
            pipe.zadd(rkey, {f"{now}:{uuid.uuid4().hex}": now})
            pipe.expire(rkey, self.seconds)
        pipe.zcard(rkey)
        pipe.zrange(rkey, 0, 0, withscores=True)
        *_, count, oldest = pipe.execute()
        oldest_time = oldest[0][1] if oldest else now
        return count, self.seconds - (now - oldest_time)

    # --- Memory fallback ---

    def _recent(self, key: str) -> deque:
        now = time.monotonic()
        if len(self._events) > 10_000:
            self._events = {k: v for k, v in self._events.items() if v and now - v[-1] < self.seconds}
        events = self._events.setdefault(key, deque())
        while events and now - events[0] >= self.seconds:
            events.popleft()
        return events

    def _memory_count(self, key: str, add: bool) -> tuple[int, float]:
        with self._lock:
            events = self._recent(key)
            if add:
                events.append(time.monotonic())
            wait = self.seconds - (time.monotonic() - events[0]) if events else 0
            return len(events), wait

    def _count(self, key: str, add: bool) -> tuple[int, float]:
        """Events in the current window, and seconds until the oldest expires."""
        if _redis is not None:
            try:
                return self._redis_count(key, add)
            except Exception as error:
                logger.warning("Redis rate limit unavailable, using memory: %s", error)
        return self._memory_count(key, add)

    def add(self, key: str) -> int:
        """Record one event and return how many are in the current window."""
        return self._count(key, add=True)[0]

    def check(self, key: str) -> None:
        """Raise 429 when the key has used up its allowance."""
        count, wait = self._count(key, add=False)
        if count < self.limit:
            return
        wait = int(wait) + 1
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Bạn thao tác quá nhiều lần. Vui lòng thử lại sau {max(1, round(wait / 60))} phút.",
            headers={"Retry-After": str(wait)},
        )

    def use(self, key: str) -> None:
        self.check(key)
        self.add(key)

    def reset(self, key: str) -> None:
        if _redis is not None:
            try:
                _redis.delete(self._redis_key(key))
            except Exception as error:
                logger.warning("Redis rate limit reset failed: %s", error)
        with self._lock:
            self._events.pop(key, None)

    def clear(self) -> None:
        """Forget every key held in memory. Used by tests."""
        with self._lock:
            self._events.clear()
