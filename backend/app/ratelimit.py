import time
from collections import defaultdict, deque
from threading import Lock
from fastapi import HTTPException, Request

_hits: dict[str, deque] = defaultdict(deque)
_lock = Lock()

def client_ip(request: Request) -> str:
    # Behind Render/Vercel the real client is in X-Forwarded-For (best effort).
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"

def hit(key: str, limit: int, window_s: int, message: str = "Too many requests. Please try again later.") -> None:
    """Sliding-window limit. In-memory, so it is per server process (fine for a single instance)."""
    now = time.monotonic()
    with _lock:
        q = _hits[key]
        while q and now - q[0] > window_s:
            q.popleft()
        if len(q) >= limit:
            retry = int(window_s - (now - q[0])) + 1
            raise HTTPException(429, message, headers={"Retry-After": str(retry)})
        q.append(now)
        if len(_hits) > 10000:  # drop idle keys so memory cannot grow without bound
            for k in [k for k, v in _hits.items() if not v or now - v[-1] > window_s]:
                _hits.pop(k, None)
