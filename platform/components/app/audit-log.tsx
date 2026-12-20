import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AuditLog } from "@/lib/types";

export function AuditLog({ logs }: { logs: AuditLog[] }) {
  if (logs.length === 0) {
    return <p className="text-sm text-muted-foreground">Chưa có nhật ký audit nào.</p>;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Thời gian</TableHead>
          <TableHead>Hành động</TableHead>
          <TableHead>Thành viên</TableHead>
          <TableHead>Chi tiết</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {logs.map((log) => (
          <TableRow key={log.id}>
            <TableCell className="whitespace-nowrap text-xs">
              {new Date(log.created_at).toLocaleString("vi-VN")}
            </TableCell>
            <TableCell>
              <Badge variant="outline">{log.action}</Badge>
            </TableCell>
            <TableCell className="text-xs">
              {log.actor_email ?? log.actor ?? "system"}
            </TableCell>
            <TableCell className="text-xs">
              {log.meta ? (
                <details>
                  <summary className="cursor-pointer text-muted-foreground">Meta</summary>
                  <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted p-2 text-[11px]">
                    {JSON.stringify(log.meta, null, 2)}
                  </pre>
                </details>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
