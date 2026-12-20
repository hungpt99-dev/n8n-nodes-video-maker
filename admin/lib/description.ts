import type { TaskRecord } from './types';

/** Description used for TikTok/Buffer posts; mirrors the server-side builder. */
export function buildDescription(task: TaskRecord): string {
  const lines: string[] = [];
  if (task.topic?.trim()) lines.push(task.topic.trim());
  if (task.products.length > 0) {
    lines.push('', 'Sản phẩm:');
    task.products.forEach((p, i) => {
      lines.push(`${i + 1}. ${p.name}`);
      if (p.productLink) lines.push(`   ${p.productLink}`);
    });
  }
  return lines.join('\n');
}

export function affiliateLinks(task: TaskRecord): string[] {
  return task.products
    .map((p) => p.productLink)
    .filter((l): l is string => Boolean(l));
}
