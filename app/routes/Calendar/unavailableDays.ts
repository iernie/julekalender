import { getDay } from "date-fns";
import type { CalendarType, UserType } from "../../types";

/** Days beyond the remaining gift supply, excluding weekends and existing winners. */
export const unavailableDays = (
  year: number,
  settings: CalendarType["settings"],
  users: Array<Pick<UserType, "won">> | undefined,
): Set<number> => {
  const unavailable = new Set<number>();
  const giftsPerUser = settings.giftsPerUser;
  if (giftsPerUser === undefined || !users) return unavailable;

  let remaining = users.reduce(
    (total, user) => total + Math.max(0, giftsPerUser - user.won.length),
    0,
  );
  const winners = new Set(users.flatMap((user) => user.won));

  for (let day = 1; day <= 24; day++) {
    const weekday = getDay(new Date(year, 11, day));
    if (winners.has(String(day)) || (settings.ignoreWeekends && (weekday === 0 || weekday === 6))) {
      continue;
    }
    if (remaining > 0) {
      remaining--;
    } else {
      unavailable.add(day);
    }
  }
  return unavailable;
};
