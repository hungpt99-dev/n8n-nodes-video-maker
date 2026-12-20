import Link from "next/link";
import { Clapperboard, LayoutDashboard, Settings } from "lucide-react";
import { requireUser, getProfile } from "@/lib/auth";
import { AppSidebar } from "@/components/app/app-sidebar";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { LogoutButton } from "@/components/app/logout-button";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const profile = await getProfile(user.id);

  return (
    <div className="min-h-dvh bg-background">
      <div className="sticky top-0 z-40 border-b border-border bg-card md:hidden">
        <div className="flex items-center justify-between px-4 py-2">
          <Link href="/projects" className="flex items-center gap-2 text-sm font-semibold">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Clapperboard className="h-4 w-4" />
            </span>
            Video Maker
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <LogoutButton />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2">
          {[
            { href: "/projects", label: "Dự án", icon: LayoutDashboard },
            { href: "/review", label: "Review", icon: Clapperboard },
            { href: "/settings", label: "Cài đặt", icon: Settings },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="md:flex">
        <AppSidebar email={user.email} role={profile?.role} />
        <div className="min-w-0 flex-1">
          <div className="hidden items-center justify-between border-b border-border px-6 py-3 md:flex">
            <div className="flex items-center gap-2 text-sm">
              <Clapperboard className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium">Video Maker Platform</span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <LogoutButton />
            </div>
          </div>
          <main className="p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
