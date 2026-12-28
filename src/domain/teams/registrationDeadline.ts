const zone = "Europe/Rome";
const day = new Intl.DateTimeFormat("sv-SE", { timeZone: zone });
const hour = new Intl.DateTimeFormat("it-IT", { timeZone: zone, hour: "2-digit", hourCycle: "h23" });

export function italianDay(ms = Date.now()) {
  return day.format(ms);
}

export function endOfItalianDay(date: string) {
  // At UTC midnight Rome is already one or two hours into the next day.
  const utc = Date.parse(date + "T00:00:00Z") + 86400000;
  return utc - Number(hour.format(utc)) * 3600000;
}

export function remainingTime(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(seconds / 86400);
  const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
  return days ? days + " g " + clock : clock;
}
