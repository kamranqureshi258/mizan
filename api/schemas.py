from __future__ import annotations
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from typing import Annotated, Literal

from pydantic import (BaseModel, ConfigDict, Field, PlainSerializer,
                      AwareDatetime, model_validator)

Money = Annotated[Decimal, PlainSerializer(
    lambda v: format(v.quantize(Decimal("0.01")), "f"),
    return_type=str, when_used="json")]
Ratio = Annotated[Decimal, PlainSerializer(
    lambda v: format(v.quantize(Decimal("0.000001")), "f"),
    return_type=str, when_used="json")]
Price = Annotated[Decimal, PlainSerializer(
    lambda v: format(v.quantize(Decimal("0.0001")), "f"),
    return_type=str, when_used="json")]

CURRENCIES = {"USD", "EUR", "GBP", "CHF", "CAD", "AUD", "JPY", "INR", "SGD", "MYR"}


class SourceKind(str, Enum):
    SEC_XBRL = "sec_xbrl"
    YFINANCE = "yfinance"
    HALAL_TERMINAL = "halal_terminal"
    USER_SUPPLIED = "user_supplied"
    CACHED = "cached"


class Trust(str, Enum):
    VERIFIED = "verified"
    UNVERIFIED = "unverified"
    STALE = "stale"


class Provenance(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: SourceKind
    period_start: date | None = None
    period_end: date | None = None
    fetched_at: AwareDatetime
    as_of_date: date | None = None
    trust: Trust
    citation: str | None = Field(None, max_length=500)

    @model_validator(mode="after")
    def _check_invariants(self):
        if self.period_start and self.period_end and self.period_end < self.period_start:
            raise ValueError("period_end must be >= period_start")
        if self.source == SourceKind.USER_SUPPLIED and self.trust != Trust.UNVERIFIED:
            raise ValueError("USER_SUPPLIED must be UNVERIFIED")
        if self.source in (SourceKind.SEC_XBRL, SourceKind.YFINANCE) and self.trust == Trust.UNVERIFIED:
            raise ValueError(f"{self.source} cannot be UNVERIFIED")
        return self


class GateStatus(str, Enum):
    OK = "ok"
    MISSING_INPUT = "missing_input"
    STALE = "stale"
    FAILED = "failed"
    UNKNOWN = "unknown"


class GateReason(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str = Field(max_length=64)
    field: str | None = Field(None, max_length=64)
    message: str = Field(max_length=300)
    fix_hint: str | None = Field(None, max_length=300)


class Gate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Literal["zakat", "purification", "compliance"]
    status: GateStatus
    reasons: list[GateReason] = Field(default_factory=list)


class EquationTerm(BaseModel):
    model_config = ConfigDict(extra="forbid")
    label: str = Field(max_length=100)
    value: Decimal | None = Field(None, allow_inf_nan=False)
    unit: Literal["money", "ratio", "shares", "percent"]
    currency: str | None = None
    missing_reason: str | None = Field(None, max_length=200)
    provenance: Provenance | None = None

    @model_validator(mode="after")
    def _check(self):
        if self.unit == "money" and self.currency is None:
            raise ValueError("money term requires currency")
        if self.currency is not None and self.currency not in CURRENCIES:
            raise ValueError(f"unsupported currency: {self.currency}")
        if self.value is None and self.missing_reason is None:
            raise ValueError("value is None requires missing_reason")
        if self.value is not None and self.value < 0 and self.unit in ("money", "shares", "ratio"):
            raise ValueError(f"{self.unit} cannot be negative")
        return self


class PurificationDerivation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: GateStatus
    terms: list[EquationTerm]
    operator: str = "×"
    result: Money | None = None
    currency: str
    formula_text: str = Field(max_length=500)


class ZakatDerivation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: GateStatus
    base_terms: list[EquationTerm]
    base_result: Money | None = None
    rate: Ratio = Decimal("0.025")
    result: Money | None = None
    currency: str
    formula_text: str = Field(max_length=500)


class PositionBase(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ticker: str = Field(min_length=1, max_length=10, pattern=r"^[A-Z0-9.\-]+$")
    shares: Decimal = Field(ge=0, allow_inf_nan=False)
    currency: str = Field(min_length=3, max_length=3)
    cost_basis: Money | None = None

    @model_validator(mode="after")
    def _ccy(self):
        if self.currency not in CURRENCIES:
            raise ValueError(f"unsupported currency: {self.currency}")
        return self


class PositionPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    shares: Decimal | None = Field(None, ge=0, allow_inf_nan=False)
    price: Price | None = Field(None, ge=0, allow_inf_nan=False)
    dividend: Money | None = Field(None, ge=0, allow_inf_nan=False)
    ratio: Ratio | None = Field(None, ge=0, le=1, allow_inf_nan=False)
    version: int = Field(strict=True, ge=0)
