from providers.base import ProviderResult, ProviderStatus


class YFinanceClient:
    def quote(self, ticker: str) -> ProviderResult:
        return ProviderResult(status=ProviderStatus.ERROR, detail="not implemented")
