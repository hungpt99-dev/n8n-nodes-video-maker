import { redirect } from "next/navigation";
import { requireUser, getProfile } from "@/lib/auth";
import { SettingsWorkspace } from "@/components/app/settings-workspace";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const profile = await getProfile(user.id);

  if (profile?.role !== "admin") redirect("/projects");

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Cài đặt</h1>
        <p className="text-sm text-muted-foreground">
          Cấu hình n8n, TTS, timezone mặc định và thông báo. Các giá trị secret
          được che hiển thị.
        </p>
      </div>
      <SettingsWorkspace />
    </div>
  );
}
