"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getBrowserClient } from "@/lib/supabase/client";
import { getClientTranslator } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/core";

export function LoginForm({ locale }: { locale: Locale }) {
  const t = getClientTranslator(locale);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      const supabase = getBrowserClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) throw error;
      setSent(true);
      toast.success(t("login.sent"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("login.sendFailed"));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <main className="grid min-h-dvh place-items-center bg-muted/30 p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl">{t("login.checkEmailTitle")}</CardTitle>
            <CardDescription>{t("login.checkEmailBody", { email })}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => setSent(false)}>
              {t("login.useAnotherEmail")}
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ClapperboardIcon />
          </div>
          <CardTitle className="text-xl">{t("app.name")}</CardTitle>
          <CardDescription>{t("login.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={t("login.emailPlaceholder")}
              />
            </div>
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              {t("login.submit")}
            </Button>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">{t("login.hint")}</p>
        </CardContent>
      </Card>
    </main>
  );
}

function ClapperboardIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m20 6 4-4" />
      <path d="M4 6h16v12H4z" />
      <path d="M4 10h16" />
      <path d="M8 21v-4" />
      <path d="M16 21v-4" />
    </svg>
  );
}
