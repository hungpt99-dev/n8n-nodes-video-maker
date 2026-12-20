import type { ProductInput } from './types';

export interface FileParseResult {
  products: ProductInput[];
  errors: string[];
  skipped: number;
}

const MAX_FILE_PRODUCTS = 20;

function normHeader(cell: string): string {
  return cell.trim().toLowerCase().replace(/[\s_-]/g, '');
}

function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function toProduct(raw: unknown, index: number): ProductInput | null {
  let name = '';
  let imageUrl = '';
  let productLink: string | undefined;

  if (Array.isArray(raw)) {
    name = String(raw[0] ?? '').trim();
    imageUrl = String(raw[1] ?? '').trim();
    productLink = raw[2] ? String(raw[2]).trim() : undefined;
  } else if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    name = String(o.name ?? o.ten ?? o.product ?? o.title ?? '').trim();
    imageUrl = String(o.imageUrl ?? o.image_url ?? o.image ?? o.url ?? o.anh ?? '').trim();
    const link = o.productLink ?? o.product_link ?? o.affiliate ?? o.link;
    productLink = link ? String(link).trim() : undefined;
  } else {
    return null;
  }

  if (!name) name = `Sản phẩm ${index + 1}`;
  if (!/^https?:\/\//i.test(imageUrl)) return null;
  if (productLink && !/^https?:\/\//i.test(productLink)) return null;

  return { name, imageUrl, productLink };
}

/** Parse CSV / pipe-delimited text or JSON into products. */
export function parseProductsFile(text: string, fileName = ''): FileParseResult {
  const trimmed = text.trim();
  const products: ProductInput[] = [];
  const errors: string[] = [];
  let skipped = 0;

  if (!trimmed) return { products, errors: ['File rỗng.'], skipped };

  try {
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.products)
          ? parsed.products
          : Array.isArray(parsed?.data)
            ? parsed.data
            : null;

      if (!list) return { products, errors: ['JSON phải là mảng sản phẩm hoặc { "products": [...] }.'], skipped };

      const listItems: unknown[] = list;
      listItems.forEach((raw: unknown, i: number) => {
        const p = toProduct(raw, i + 1);
        if (p) products.push(p);
        else {
          skipped += 1;
          errors.push(`Dòng JSON ${i + 1}: thiếu tên/URL ảnh hợp lệ.`);
        }
      });

      if (products.length === 0 && errors.length === 0) {
        errors.push('Không có sản phẩm hợp lệ nào trong file.');
      }
      return { products, errors, skipped };
    }
  } catch {
    errors.push('File JSON không hợp lệ.');
    return { products, errors, skipped };
  }

  // Drop blank lines and '#' comments, keeping the original line numbers.
  const lines = trimmed.split(/\r?\n/);
  const keptLines: { line: number; text: string }[] = [];
  lines.forEach((line, i) => {
    if (line.trim() !== '' && !line.trim().startsWith('#')) {
      keptLines.push({ line: i + 1, text: line });
    }
  });

  if (keptLines.length === 0) return { products, errors: ['File rỗng.'], skipped };

  const first = keptLines[0].text;
  const delimiter = first.includes('\t')
    ? '\t'
    : first.includes('|') && !first.includes(',')
      ? '|'
      : ',';

  const rows = parseDelimited(
    keptLines.map((l) => l.text).join('\n'),
    delimiter,
  );
  if (rows.length === 0) return { products, errors: ['Không đọc được dòng nào.'], skipped };

  const normCells = rows[0].map(normHeader);
  const headerNames = new Set([
    'name', 'ten', 'product', 'productname', 'title',
    'image', 'imageurl', 'url', 'anh',
    'link', 'productlink', 'affiliate',
  ]);
  const looksLikeHeader = normCells.some((c) => headerNames.has(c));

  const start = looksLikeHeader ? 1 : 0;
  const index = (...names: string[]) => {
    for (const n of names) {
      const i = normCells.indexOf(normHeader(n));
      if (i >= 0) return i;
    }
    return -1;
  };

  let colName = 0;
  let colImage = 1;
  let colLink = 2;

  if (looksLikeHeader) {
    colName = Math.max(0, index('name', 'ten', 'product', 'productname', 'title'));
    colImage = index('image', 'imageurl', 'url', 'anh');
    colLink = index('productlink', 'link', 'affiliate');
    if (colImage < 0) colImage = 1;
    if (colLink < 0) colLink = -1;
  }

  let limitHit = false;
  rows.slice(start).forEach((row, i) => {
    if (products.length >= MAX_FILE_PRODUCTS) {
      limitHit = true;
      return;
    }
    const raw = [
      row[colName] ?? '',
      row[colImage] ?? '',
      colLink >= 0 ? row[colLink] ?? '' : '',
    ];
    const lineNo = keptLines[start + i]?.line ?? start + i + 2;
    const p = toProduct(raw, lineNo);
    if (p) products.push(p);
    else {
      skipped += 1;
      errors.push(`Dòng ${lineNo}: thiếu tên/URL ảnh hợp lệ.`);
    }
  });
  if (limitHit) {
    errors.push(`Tối đa ${MAX_FILE_PRODUCTS} sản phẩm cho mỗi file; các dòng phía sau bị bỏ.`);
  }

  if (products.length === 0 && errors.length === 0) {
    errors.push('Không có sản phẩm hợp lệ nào. Dùng định dạng: tên | URL ảnh | link affiliate.');
  }

  return { products, errors, skipped };
}
