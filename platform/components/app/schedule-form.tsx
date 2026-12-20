"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { describeSchedule, nextRun } from "@/lib/schedule";
import type { Project } from "@/lib/types";

const timezones = [
  "Asia/Ho_Chi_Minh",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "UTC",
  "Europe/London",
  "America/New_York",
];

const DAY_OPTIONS = [
  { value: 0, label: "CN" },
  { value: 1, label: "T2" },
  { value: 2, label: "T3" },
  { value: 3, label: "T4" },
  { value: 4, label: "T5" },
  { value: 5, label: "T6" },
  { value: 6, label: "T7" },
];

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

export function ScheduleForm({ project }: { project: Project }) {
  const router = useRouter();
  const parts = project.schedule_cron.split(/\s+/);
  const simple =
    parts.length === 5 &&
    /^\d+$/.test(parts[0]) &&
    /^\d+$/.test(parts[1]) &&
    parts[2] === "*" &&
    parts[3] === "*" &&
    /^[0-9,\-*]+$/.test(parts[4]);

  const [selectedDays, setSelectedDays] = useState<number[]>(
    simple && parts[4] !== "*" ? parts[4].split(",").map(Number) : [1, 3, 5]
  );
  const [time, setTime] = useState(
    simple ? `${pad(Number(parts[1]))}:${pad(Number(parts[0]))}` : "09:00"
  );
  const [timezone, setTimezone] = useState(project.timezone);
  const [advanced, setAdvanced] = useState(!simple);
  const [cron, setCron] = useState(project.schedule_cron);
  const [saving, setSaving] = useState(false);

  const previewCron = useMemo(() => {
    if (advanced) return cron;
    const [hour, minute] = time.split(":");
    return `${minute} ${hour} * * ${selectedDays.length ? selectedDays.join(",") : "*"}`;
  }, [advanced, cron, time, selectedDays]);

  const preview = useMemo(() => {
    try {
      return describeSchedule(previewCron, timezone);
    } catch {
      return "Cron hoặc timezone không hợp lệ.";
    }
  }, [previewCron, timezone]);

  const next = useMemo(() => {
    try {
      return nextRun(previewCron, timezone);
    } catch {
      return null;
    }
  }, [previewCron, timezone]);

  function toggleDay(value: number) {
    setSelectedDays((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value].sort((a, b) => a - b)
    );
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ schedule_cron: previewCron, timezone }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Không lưu được lịch chạy.");
      toast.success("Đã lưu lịch chạy.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được lịch chạy.");
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label>Ngày trong tuần</Label>
          <div className="flex flex-wrap gap-2">
            {DAY_OPTIONS.map((day) => (
              <button
                key={day.value}
                type="button"
                onClick={() => toggleDay(day.value)}
                className={
                  selectedDays.includes(day.value)
                    ? "rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
                    : "rounded-md border border-input px-3 py-1.5 text-sm hover:bg-muted"
                }
              >
                {day.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="time">Giờ chạy</Label>
          <Input
            id="time"
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            required
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="timezone">Timezone</Label>
          <Select value={timezone} onValueChange={setTimezone}>
            <SelectTrigger id="timezone">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([...timezones, timezone])].map((zone) => (
                <SelectItem key={zone} value={zone}>
                  {zone}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="advanced">Cron nâng cao</Label>
          <div className="flex gap-2">
            <Input
              id="advanced"
              value={advanced ? cron : previewCron}
              disabled={!advanced}
              onChange={(event) => setCron(event.target.value)}
              placeholder="0 9 * * 1,3,5"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => setAdvanced((value) => !value)}
            >
              {advanced ? "Dùng nhanh" : "Cron"}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
        <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div>
          <p className="font-medium">{preview}</p>
          <p className="text-muted-foreground">
            {next ? `Lần chạy tiếp theo: ${next.toLocaleString("vi-VN")}` : "Cron không hợp lệ."}
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          Lưu lịch
        </Button>
      </div>
    </form>
  );
}
