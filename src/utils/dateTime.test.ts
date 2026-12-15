import { describe, expect, it } from "vitest";
import { fromDateTimeLocalValue, toDateTimeLocalValue } from "./dateTime";

describe("date time form conversion", () => {
  it("round trips a valid local date value", () => {
    const iso = fromDateTimeLocalValue("2026-06-11T20:30");
    expect(iso).not.toBeNull();
    expect(toDateTimeLocalValue(iso)).toBe("2026-06-11T20:30");
  });

  it("returns null or empty string for missing values", () => {
    expect(fromDateTimeLocalValue("")).toBeNull();
    expect(toDateTimeLocalValue(null)).toBe("");
  });
});
