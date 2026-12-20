import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProjectStats } from "@/lib/types";

export function StatsCards({ stats }: { stats: ProjectStats }) {
  const cards = [
    { label: "Tổng task", value: stats.total, hint: "Tất cả task của dự án" },
    { label: "Chờ duyệt", value: stats.awaitingReview, hint: "Đang trong review queue" },
    { label: "Đã đăng", value: stats.published, hint: `${stats.approved} đã duyệt` },
    { label: "Thất bại", value: stats.failed, hint: `Tỷ lệ thành công: ${stats.successRate}%` },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-normal text-muted-foreground">
              {card.label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{card.value}</p>
            <p className="text-xs text-muted-foreground">{card.hint}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
