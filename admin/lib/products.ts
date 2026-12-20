import type { ProductInput, SortBy } from './types';

export interface ProductParseResult {
  products: ProductInput[];
  errors: string[];
}

/** Parses `tên | URL ảnh | link affiliate` lines. Blank lines and # comments are ignored. */
export function parseProductsText(text: string): ProductParseResult {
  const lines = text.split(/\r?\n/);
  const products: ProductInput[] = [];
  const errors: string[] = [];

  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;

    const parts = line.split('|').map((p) => p.trim());
    if (parts.length < 2) {
      errors.push(
        `Dòng ${index + 1}: thiếu URL ảnh. Định dạng: tên | URL ảnh | link affiliate (tuỳ chọn)`,
      );
      return;
    }

    const name = parts[0] || `Sản phẩm ${index + 1}`;
    const imageUrl = parts[1];
    const productLink = parts[2] || undefined;

    if (!/^https?:\/\//i.test(imageUrl)) {
      errors.push(`Dòng ${index + 1}: URL ảnh phải bắt đầu bằng http:// hoặc https://`);
      return;
    }
    if (productLink && !/^https?:\/\//i.test(productLink)) {
      errors.push(`Dòng ${index + 1}: link affiliate phải bắt đầu bằng http:// hoặc https://`);
      return;
    }

    products.push({ name, imageUrl, productLink });
  });

  return { products, errors };
}

export function productsToText(products: ProductInput[]): string {
  return products
    .map((p) => [p.name, p.imageUrl, p.productLink].filter(Boolean).join(' | '))
    .join('\n');
}

export function sortProducts(
  products: ProductInput[],
  sortBy: 'input' | 'name' | 'link',
): ProductInput[] {
  if (sortBy === 'name') {
    return [...products].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }
  if (sortBy === 'link') {
    return [...products].sort((a, b) =>
      (a.productLink || '').localeCompare(b.productLink || ''),
    );
  }
  return [...products];
}

/** Server-side enforcement of "Top N" ordering. */
export function applyOrdering(
  products: ProductInput[],
  order?: { topN?: number | null; sortBy?: string } | null,
): ProductInput[] {
  let result = sortProducts(products, (order?.sortBy ?? 'input') as SortBy);
  if (order?.topN && order.topN > 0) {
    result = result.slice(0, Math.max(1, Math.trunc(order.topN)));
  }
  return result;
}
