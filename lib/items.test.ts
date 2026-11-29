import { describe, expect, it } from "vitest";
import { daysUntil, isEmergency, urgency, urgencyLabel } from "./items";

/** "YYYY-MM-DD" for today plus `days`. */
function inDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

describe("deadline wording", () => {
  it("says Expired once a deadline has passed", () => {
    expect(urgencyLabel(inDays(-1))).toBe("Expired yesterday");
    expect(urgencyLabel(inDays(-3))).toBe("Expired 3 days ago");
  });

  it("counts down when it's close", () => {
    expect(urgencyLabel(inDays(0))).toBe("Due today");
    expect(urgencyLabel(inDays(1))).toBe("Due tomorrow");
    expect(urgencyLabel(inDays(3))).toBe("Due in 3 days");
    expect(urgencyLabel(inDays(10))).toBeNull();
    expect(urgencyLabel(null)).toBeNull();
  });
});

describe("needs attention", () => {
  const base = { urgent: false, status: "todo" as const };

  it("includes expired letters and confirmed warnings, but not done ones", () => {
    expect(daysUntil(inDays(-2))).toBe(-2);
    expect(isEmergency({ ...base, deadline: inDays(-2) })).toBe(true); // expired
    expect(isEmergency({ ...base, urgent: true, deadline: inDays(20) })).toBe(true); // warning in the letter
    expect(isEmergency({ ...base, deadline: inDays(20) })).toBe(false);
    expect(isEmergency({ ...base, status: "done", deadline: inDays(-2) })).toBe(false);
  });

  it("only uses the orange 'soon' state within 3 days", () => {
    expect(urgency({ ...base, deadline: inDays(2) })).toBe("soon");
    expect(urgency({ ...base, deadline: inDays(5) })).toBe("later");
    expect(urgency({ ...base, deadline: null })).toBe("later");
  });
});
