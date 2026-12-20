export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function shortId(id: string, max = 8): string {
  if (!id) return '—';
  return id.length <= max ? id : `${id.slice(0, max)}…`;
}

export function formatViDate(iso: string | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatViTime(iso: string | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'queued':
      return 'Trong hàng đợi';
    case 'rendering':
      return 'Đang tạo video';
    case 'done':
      return 'Hoàn thành';
    case 'failed':
      return 'Thất bại';
    default:
      return status;
  }
}

export function statusClasses(status: string): string {
  switch (status) {
    case 'done':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
    case 'rendering':
      return 'bg-brand-50 text-brand-700 ring-brand-200';
    case 'queued':
      return 'bg-amber-50 text-amber-700 ring-amber-200';
    case 'failed':
      return 'bg-rose-50 text-rose-700 ring-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 ring-slate-200';
  }
}

export function isTerminal(status: string): boolean {
  return status === 'done' || status === 'failed';
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function filenameFromUrl(url: string, fallback: string): string {
  try {
    const u = new URL(url);
    const last = u.pathname.split('/').pop() || '';
    if (last && last.includes('.')) return decodeURIComponent(last);
  } catch {
    // relative or invalid URL
  }
  return fallback;
}

export function downloadUrl(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function describeProducts(products: Array<{ name: string }>): string {
  return products.map((p) => p.name).join(', ');
}
