import asyncio, time
import httpx
from providers.base import ProviderResult, ProviderStatus


class TokenBucket:
    def __init__(self, rate: float, capacity: int):
        self.rate = rate
        self.capacity = capacity
        self.tokens = float(capacity)
        self.last = time.monotonic()
        self._lock = asyncio.Lock()

    async def acquire(self):
        async with self._lock:
            now = time.monotonic()
            self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
            self.last = now
            if self.tokens < 1:
                await asyncio.sleep((1 - self.tokens) / self.rate)
                self.tokens = 0
            else:
                self.tokens -= 1


class SecClient:
    RATE_LIMIT = 8.0
    BURST = 8

    def __init__(self, user_agent: str):
        if "\r" in user_agent or "\n" in user_agent:
            raise ValueError("SEC_USER_AGENT must not contain CR/LF")
        self.bucket = TokenBucket(self.RATE_LIMIT, self.BURST)
        self.http = httpx.AsyncClient(
            base_url="https://data.sec.gov",
            headers={"User-Agent": user_agent},
            timeout=httpx.Timeout(connect=5, read=30, write=10, pool=5),
        )

    async def company_facts(self, cik: str) -> ProviderResult:
        await self.bucket.acquire()
        for attempt in range(3):
            try:
                r = await self.http.get(f"/api/xbrl/companyfacts/CIK{cik}.json")
                if r.status_code == 429:
                    await asyncio.sleep(float(r.headers.get("Retry-After", "5")))
                    continue
                if r.status_code == 404:
                    return ProviderResult(status=ProviderStatus.NOT_FOUND)
                r.raise_for_status()
                return ProviderResult(status=ProviderStatus.OK, data=r.json())
            except httpx.HTTPError:
                if attempt == 2:
                    return ProviderResult(status=ProviderStatus.ERROR)
                await asyncio.sleep(2 ** attempt)
        return ProviderResult(status=ProviderStatus.RATE_LIMITED)
