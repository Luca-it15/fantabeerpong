import { expect, it } from "vitest";
import { endOfItalianDay, italianDay, remainingTime } from "./registrationDeadline";

it.each([
  ["2026-03-28", "2026-03-28T23:00:00Z"],
  ["2026-03-29", "2026-03-29T22:00:00Z"],
  ["2026-10-24", "2026-10-24T22:00:00Z"],
  ["2026-10-25", "2026-10-25T23:00:00Z"],
  ["2026-12-31", "2026-12-31T23:00:00Z"]
])("closes after the last Italian day %s", (date, utc) => {
  const end = endOfItalianDay(date);
  expect(end).toBe(Date.parse(utc));
  expect(italianDay(end - 1)).toBe(date);
  expect(italianDay(end)).not.toBe(date);
});

it("counts the last fraction of a second and stops at zero", () => {
  expect(remainingTime(90061000)).toBe("1 g 01:01:01");
  expect(remainingTime(1)).toBe("00:00:01");
  expect(remainingTime(0)).toBe("00:00:00");
  expect(remainingTime(-1)).toBe("00:00:00");
});
