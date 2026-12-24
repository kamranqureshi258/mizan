from enum import Enum
from typing import Any
from pydantic import BaseModel


class ProviderStatus(str, Enum):
    OK = "ok"
    EMPTY = "empty"
    NOT_FOUND = "not_found"
    RATE_LIMITED = "rate_limited"
    ERROR = "error"


class ProviderResult(BaseModel):
    status: ProviderStatus
    data: Any = None
    detail: str | None = None

    @property
    def ok(self) -> bool:
        return self.status == ProviderStatus.OK


def gate_from_result(res: ProviderResult):
    from api.schemas import GateStatus
    return {
        ProviderStatus.OK:           GateStatus.OK,
        ProviderStatus.EMPTY:        GateStatus.MISSING_INPUT,
        ProviderStatus.NOT_FOUND:    GateStatus.MISSING_INPUT,
        ProviderStatus.RATE_LIMITED: GateStatus.STALE,
        ProviderStatus.ERROR:        GateStatus.UNKNOWN,
    }[res.status]
