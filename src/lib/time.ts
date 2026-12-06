const KARACHI_TZ = "Asia/Karachi";

export function formatKarachiDateTime(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: KARACHI_TZ,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatKarachiDate(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: KARACHI_TZ,
    dateStyle: "medium",
  }).format(date);
}
