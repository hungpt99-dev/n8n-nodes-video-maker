'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, Alert, Card, CardTitle } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || 'Đăng nhập thất bại.');
        return;
      }
      const next = new URLSearchParams(window.location.search).get('next');
      const safeNext =
        next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
          ? next
          : '/';
      router.replace(safeNext);
      router.refresh();
    } catch {
      setError('Không kết nối được server.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-4 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold text-white">
            VM
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Video Maker Admin</h1>
          <p className="mt-1 text-sm text-slate-500">
            Nhập mật khẩu quản trị để tiếp tục.
          </p>
        </div>
        <Card>
          <CardTitle description="Mật khẩu là biến ADMIN_PASSWORD trên server.">
            Đăng nhập
          </CardTitle>
          <form onSubmit={submit} className="space-y-3">
            {error ? <Alert tone="error">{error}</Alert> : null}
            <div>
              <label htmlFor="password" className="mb-1 block text-sm font-medium text-slate-700">
                Mật khẩu
              </label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={busy || !password}>
              {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </Button>
          </form>
        </Card>
        <p className="mt-4 text-center text-xs text-slate-500">
          Cần trợ giúp? Xem README và biến môi trường N8N_WEBHOOK_URL / ADMIN_PASSWORD.
        </p>
      </div>
    </main>
  );
}
