import CronExpressionParser from "cron-parser";
import cronstrue from "cronstrue";

const DAYS: Record<number, string> = {
  0: "Sun",
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

const DAY_NAMES_VI = {
  Sun: "CN",
  Mon: "T2",
  Tue: "T3",
  Wed: "T4",
  Thu: "T5",
  Fri: "T6",
  Sat: "T7",
};

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

function formatTime(hour: number, minute: number): string {
  return `${pad(hour)}:${pad(minute)}`;
}

function uniqueSorted(values: string[]): number[] {
  return [...new Set(values.map((value) => Number.parseInt(value, 10)))].sort(
    (a, b) => a - b
  );
}

function parseCron(cron: string, timezone: string, from: Date = new Date()) {
  return CronExpressionParser.parse(cron, {
    currentDate: from.toISOString(),
    tz: timezone,
  });
}

function parseField(field: string): number[] {
  if (field === "*") return [];
  const values: number[] = [];
  for (const part of field.split(",")) {
    const range = part.split("-");
    if (range.length === 1) {
      const value = Number.parseInt(part, 10);
      if (Number.isNaN(value)) throw new Error(`Invalid cron value: ${part}`);
      values.push(value);
    } else {
      const start = Number.parseInt(range[0], 10);
      const end = Number.parseInt(range[1], 10);
      for (let value = start; value <= end; value += 1) values.push(value);
    }
  }
  return uniqueSorted(values.map(String));
}

export function describeSchedule(cron: string, timezone: string): string {
  try {
    parseCron(cron, timezone);
  } catch {
    // Fall back to cronstrue's description for exotic expressions.
    try {
      return cronstrue.toString(cron, { locale: "en" });
    } catch {
      throw new Error(`Cron expression không hợp lệ: ${cron}`);
    }
  }
  const parts = cron.split(/\s+/);
  if (parts.length !== 5) {
    try {
      return cronstrue.toString(cron, { locale: "en" });
    } catch {
      throw new Error(`Cron expression không hợp lệ: ${cron}`);
    }
  }

  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;
  const minutes = parseField(minute);
  const hours = parseField(hour);
  const days = parseField(dayOfWeek);
  const daysOfMonth = parseField(dayOfMonth);

  if (days.length > 0 && daysOfMonth.length === 0 && hours.length === 1 && minutes.length === 1) {
    const dayLabels = days.map((day) => DAYS[Number(day) % 7] ?? day);
    const dayLabel = dayLabels.join("/");
    return `Every ${dayLabel} at ${formatTime(Number(hours[0]), Number(minutes[0]))} ${timezone}`;
  }

  if (daysOfMonth.length > 0 && days.length === 0 && hours.length === 1 && minutes.length === 1) {
    if (daysOfMonth.length === 1) {
      return `Every day at ${formatTime(Number(hours[0]), Number(minutes[0]))} ${timezone} (ngày ${daysOfMonth[0]} mỗi tháng)`;
    }
    return `On days ${daysOfMonth.join("/")} of each month at ${formatTime(Number(hours[0]), Number(minutes[0]))} ${timezone}`;
  }

  if (hours.length === 1 && minutes.length === 1 && days.length === 0 && daysOfMonth.length === 0) {
    return `Every day at ${formatTime(Number(hours[0]), Number(minutes[0]))} ${timezone}`;
  }

  try {
    return cronstrue.toString(cron, { locale: "en" });
  } catch {
    return cron;
  }
}

export function nextRun(cron: string, timezone: string, from: Date = new Date()): Date {
  const interval = parseCron(cron, timezone, from);
  return interval.next().toDate();
}

export function schedulePreview(cron: string, timezone: string, from: Date = new Date()): string {
  const description = describeSchedule(cron, timezone);
  const next = nextRun(cron, timezone, from);
  return `${description}. Lần chạy tiếp theo: ${next.toISOString()}`;
}

export function validateCron(cron: string, timezone: string): boolean {
  try {
    parseCron(cron, timezone);
    return true;
  } catch {
    return false;
  }
}

export function dayLabels(cron: string, timezone: string): string[] {
  const parts = cron.split(/\s+/);
  if (parts.length !== 5) return [];
  const days = parseField(parts[4]);
  return days.map((day) => DAYS[Number(day)] ?? day);
}
