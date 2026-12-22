import { redirect } from "next/navigation";
import { requireUser, getProfile } from "@/lib/auth";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import { SettingsWorkspace } from "@/components/app/settings-workspace";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const t = getTranslator(getLocale());

  if (profile?.role !== "admin") redirect("/projects");

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("settings.description")}</p>
      </div>
      <SettingsWorkspace />
    </div>
  );
}
