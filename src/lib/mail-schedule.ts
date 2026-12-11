export type MailFrequency = "once" | "daily" | "weekly" | "monthly";

export type PlanEnd = "once" | "until" | "count";

export function parseDhakaDateTime(value: string): string {
  if (!value) throw new Error("সময় নির্বাচন করুন।");
  const parsed = new Date(`${value}:00+06:00`);
  if (Number.isNaN(parsed.getTime())) throw new Error("সঠিক তারিখ ও সময় দিন।");
  return parsed.toISOString();
}

export function formatDhakaDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("bn-BD", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function toDhakaInputValue(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values["year"]}-${values["month"]}-${values["day"]}T${values["hour"]}:${values["minute"]}`;
}

export function parseRecipients(value: string): string[] {
  const emails = value
    .split(/[\s,;]+/u)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(emails)];
}