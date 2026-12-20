"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, ExternalLink, KeyRound, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Project, ProjectApiKey } from "@/lib/types";

export function N8nFlowCard({
  project,
  n8nBaseUrl,
}: {
  project: Project;
  n8nBaseUrl: string;
}) {
  const router = useRouter();
  const [workflowId, setWorkflowId] = useState(project.n8n_workflow_id ?? "");
  const [workflowUrl, setWorkflowUrl] = useState(project.n8n_workflow_url ?? "");
  const [saving, setSaving] = useState(false);
  const [keys, setKeys] = useState<ProjectApiKey[]>([]);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [keyName, setKeyName] = useState("n8n");

  const loadKeys = useCallback(async () => {
    const response = await fetch(`/api/projects/${project.id}/keys`);
    if (response.ok) setKeys((await response.json()) as ProjectApiKey[]);
  }, [project.id]);

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  async function saveFlow(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          n8n_workflow_id: workflowId || null,
          n8n_workflow_url: workflowUrl || null,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Không lưu được workflow n8n.");
      toast.success("Đã lưu workflow n8n.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được workflow n8n.");
    } finally {
      setSaving(false);
    }
  }

  async function createKey() {
    const response = await fetch(`/api/projects/${project.id}/keys`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: keyName }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      toast.error(data?.error ?? "Không tạo API key.");
      return;
    }
    setNewKey(data.key as string);
    toast.success("Đã tạo API key. Đây là lần hiển thị duy nhất.");
    await loadKeys();
  }

  async function revokeKey(id: string) {
    if (!window.confirm("Thu hồi API key này?")) return;
    const response = await fetch(`/api/projects/${project.id}/keys/${id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      toast.error("Không thu hồi được API key.");
      return;
    }
    setNewKey(null);
    toast.success("Đã thu hồi API key.");
    await loadKeys();
  }

  const openUrl =
    project.n8n_workflow_url ||
    (workflowId ? `${n8nBaseUrl}/workflow/${workflowId}` : "");
  const configEndpoint = `${window.location.origin}/api/projects/${project.id}/config`;

  return (
    <div className="grid gap-4">
      <Card>
        <form onSubmit={saveFlow}>
          <CardHeader>
            <CardTitle>Quy trình n8n</CardTitle>
            <CardDescription>
              Mỗi dự án có thể trỏ tới một workflow khác nhau trong n8n.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="workflow-id">Workflow ID</Label>
                <Input
                  id="workflow-id"
                  value={workflowId}
                  onChange={(event) => setWorkflowId(event.target.value)}
                  placeholder="Nhập ID workflow"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="workflow-url">Workflow URL</Label>
                <Input
                  id="workflow-url"
                  value={workflowUrl}
                  onChange={(event) => setWorkflowUrl(event.target.value)}
                  placeholder="https://n8n.home.arpa/workflow/<id>"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={saving}>
                Lưu workflow
              </Button>
              {openUrl ? (
                <Button asChild variant="outline">
                  <a href={openUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" />
                    Mở trong n8n
                  </a>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4" />
            API key cho n8n
          </CardTitle>
          <CardDescription>
            n8n dùng header <code>x-project-api-key</code> để gọi{" "}
            <code>/config</code> và webhook callbacks.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="grid gap-2 sm:flex-1">
              <Label htmlFor="key-name">Tên key</Label>
              <Input
                id="key-name"
                value={keyName}
                onChange={(event) => setKeyName(event.target.value)}
                placeholder="n8n scheduled workflow"
              />
            </div>
            <Button type="button" onClick={createKey}>
              Tạo API key
            </Button>
          </div>

          {newKey ? (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              <p className="mb-1 font-medium">API key mới (chỉ hiển thị một lần):</p>
              <Input value={newKey} readOnly />
            </div>
          ) : null}

          {keys.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có API key nào.</p>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-2">Tên</th>
                    <th className="py-2 pr-2">Prefix</th>
                    <th className="py-2 pr-2">Dùng lần cuối</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {keys.map((key) => (
                    <tr key={key.id} className="border-b border-border/60">
                      <td className="py-2 pr-2">{key.name}</td>
                      <td className="py-2 pr-2 font-mono text-xs">{key.key_prefix}…</td>
                      <td className="py-2 pr-2 text-muted-foreground">
                        {key.last_used_at
                          ? new Date(key.last_used_at).toLocaleString("vi-VN")
                          : "Chưa dùng"}
                      </td>
                      <td className="py-2 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => void revokeKey(key.id)}
                          aria-label="Thu hồi key"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid gap-2">
            <Label>Endpoint cấu hình cho n8n</Label>
            <Textarea value={configEndpoint} readOnly rows={2} />
            <p className="text-xs text-muted-foreground">
              Header: <code>x-project-api-key: &lt;key&gt;</code>. Trả về content_config,
              schedule_cron, timezone, publish_targets, approval_policy và workflow ID.
            </p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => navigator.clipboard.writeText(configEndpoint)}
          >
            <Copy className="h-4 w-4" />
            Sao chép endpoint
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
