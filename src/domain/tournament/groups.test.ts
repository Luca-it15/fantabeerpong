import { describe, expect, it } from "vitest";
import {
  getGroupCapacityMap,
  isManualGroupDrawComplete,
  sanitizeGroupDrawAssignments
} from "./groups";

describe("group assignment rules", () => {
  it("balances capacity across groups", () => {
    expect(Object.fromEntries(getGroupCapacityMap(5, 2))).toEqual({ "Girone A": 3, "Girone B": 2 });
  });

  it("removes invalid and over-capacity manual assignments", () => {
    expect(sanitizeGroupDrawAssignments(
      ["t1", "t2", "t3"],
      2,
      { t1: "Girone A", t2: "Girone A", t3: "Girone A", missing: "Girone B" }
    )).toEqual({ t1: "Girone A", t2: "Girone A" });
  });

  it("recognizes complete manual draws", () => {
    expect(isManualGroupDrawComplete(
      ["t1", "t2"],
      2,
      { t1: "Girone A", t2: "Girone B" }
    )).toBe(true);
  });
});
