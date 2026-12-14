import { describe, expect, it } from "vitest";
import { unavailableDays } from "../app/routes/Calendar/unavailableDays";

const days = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

describe("unavailable calendar days", () => {
  it("leaves days available when gifts are unlimited or users have not loaded", () => {
    expect([...unavailableDays(2026, {}, [{ won: [] }])]).toEqual([]);
    expect([...unavailableDays(2026, { giftsPerUser: 1 }, undefined)]).toEqual([]);
  });

  it("greys out days after the available gifts run out", () => {
    expect([...unavailableDays(2026, { giftsPerUser: 2 }, [{ won: [] }, { won: [] }])]).toEqual(
      days(5, 24),
    );
    expect([...unavailableDays(2026, { giftsPerUser: 1 }, [])]).toEqual(days(1, 24));
  });

  it("does not allocate gifts to skipped weekends", () => {
    // December 1, 2026 is a Tuesday; the first weekend is the 5th and 6th.
    expect([
      ...unavailableDays(2026, { giftsPerUser: 1, ignoreWeekends: true }, [
        { won: [] },
        { won: [] },
        { won: [] },
        { won: [] },
        { won: [] },
      ]),
    ]).toEqual([8, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24]);
  });

  it("preserves out-of-order winners and allocates only remaining gifts", () => {
    expect([...unavailableDays(2026, { giftsPerUser: 2 }, [{ won: ["10"] }, { won: [] }])]).toEqual(
      [...days(4, 9), ...days(11, 24)],
    );
  });

  it("accounts for people already over their gift limit", () => {
    expect([
      ...unavailableDays(2026, { giftsPerUser: 1 }, [{ won: ["1", "2"] }, { won: [] }]),
    ]).toEqual(days(4, 24));
  });
});
