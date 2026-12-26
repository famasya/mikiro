const DAY_MS = 86400000;
const WIB_OFFSET_MS = 25200000;

export function dailyDay(now: number) {
  return Math.floor((now + WIB_OFFSET_MS) / DAY_MS);
}

export function dailyStreak(days: number[], today: number) {
  const completed = new Set(days);
  let day = completed.has(today) ? today : today - 1;
  let streak = 0;
  while (completed.has(day)) {
    streak++;
    day--;
  }
  return streak;
}
