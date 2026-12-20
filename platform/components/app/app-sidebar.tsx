"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clapperboard, LayoutDashboard, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/projects", label: "Dự án", icon: LayoutDashboard },
  { href: "/review", label: "Review", icon: Clapperboard },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

export function AppSidebar({
  email,
  role,
}: {
  email?: string | null;
  role?: string | null;
}) {
  const pathname = usePathname();

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-card p-4 md:flex">
      <Link href="/projects" className="mb-6 flex items-center gap-2 px-2">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Clapperboard className="h-5 w-5" />
        </span>
        <span className="leading-tight">
          <span className="block text-sm font-semibold">Video Maker</span>
          <span className="block text-xs text-muted-foreground">Admin nền tảng</span>
        </span>
      </Link>

      <nav className="flex flex-col gap-1">
        {links.map((link) => {
          const active =
            pathname === link.href ||
            (link.href === "/projects" && pathname.startsWith("/projects/"));
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-primary/10 font-medium text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto rounded-lg border border-border bg-background p-3 text-xs">
        <p className="truncate font-medium">{email ?? "Không có email"}</p>
        <p className="text-muted-foreground">{role ?? "member"}</p>
      </div>
    </aside>
  );
}
