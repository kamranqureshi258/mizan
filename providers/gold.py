"""Fetch the live spot gold price in USD per gram."""
from decimal import Decimal, DecimalException, ROUND_HALF_UP
import json

import httpx


class GoldFetchError(Exception):
    """The gold price provider could not return a usable quote."""


async def fetch_gold_usd_per_gram() -> Decimal:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get("https://api.gold-api.com/price/XAU")
            response.raise_for_status()
            payload = json.loads(response.text, parse_float=Decimal, parse_int=Decimal)
            price = Decimal(str(payload["price"]))
        if not price.is_finite() or price <= 0:
            raise ValueError("Invalid ounce price")
        per_gram = (price / Decimal("31.1034768")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP)
        if not Decimal("10") <= per_gram <= Decimal("1000"):
            raise ValueError("Price outside supported range")
        return per_gram
    except (httpx.HTTPError, ValueError, TypeError, KeyError, DecimalException) as exc:
        raise GoldFetchError("Unable to fetch a valid USD gold price.") from exc
