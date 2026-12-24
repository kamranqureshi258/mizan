import { describe, expect, it } from "vitest";
import { formatMoney, formatRatio, formatShares } from "./money";

describe("decimal formatting", () => {
  it("formats money and ratios without floating point arithmetic", () => {
    expect(formatMoney("0.10", "USD")).toBe("$0.10");
    expect(formatMoney("2300.00", "USD")).toBe("$2,300.00");
    expect(formatMoney("1.005", "USD")).toBe("$1.01");
    expect(formatRatio("0.0102")).toBe("1.02%");
    expect(formatRatio("0.025")).toBe("2.50%");
    expect(formatMoney(null, undefined)).toBe("—");
    expect(formatMoney("1.00", undefined)).toBe("1.00 (currency missing)");
    expect(formatShares("10.00")).toBe("10");
  });
});
