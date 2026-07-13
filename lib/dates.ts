// Today's date (YYYY-MM-DD) as a wall-clock date in America/New_York.
// en-CA locale formats as YYYY-MM-DD.
export function todayInNewYork(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
  }).format(new Date());
}

// Previous calendar day for a YYYY-MM-DD string.
export function prevDay(dateStr: string): string {
  const dt = new Date(dateStr + "T00:00:00Z");
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

// Current wall-clock time in America/New_York as minutes since midnight.
export function nowMinutesInNewYork(): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  // Intl can emit "24" for midnight hour in some environments; normalize.
  return (hour % 24) * 60 + minute;
}
