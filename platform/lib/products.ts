import type { AspectRatio, ContentConfig, Product } from "./types";

export class ProductInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProductInputError";
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseProducts(input: string): Product[] {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  if (lines.length === 0) {
    throw new ProductInputError("Vui lòng nhập ít nhất một sản phẩm (tên | URL ảnh).");
  }

  return lines.map((line, index) => {
    const parts = line.split("|").map((part) => part.trim());
    const [name, imageUrl, productLink] = parts;
    if (!name || !imageUrl) {
      throw new ProductInputError(
        `Dòng ${index + 1} phải có định dạng: tên sản phẩm | URL ảnh | (tuỳ chọn) liên kết affiliate`
      );
    }
    if (!isHttpUrl(imageUrl)) {
      throw new ProductInputError(`Dòng ${index + 1}: URL ảnh không hợp lệ.`);
    }
    if (productLink && !isHttpUrl(productLink)) {
      throw new ProductInputError(`Dòng ${index + 1}: URL affiliate không hợp lệ.`);
    }
    return {
      name: name.slice(0, 200),
      imageUrl,
      productLink,
      order: index + 1,
    };
  });
}

export function serializeProducts(products: Product[]): string {
  return products
    .map((product) =>
      [product.name, product.imageUrl, product.productLink].filter(Boolean).join(" | ")
    )
    .join("\n");
}

export function selectTopN(products: Product[], topN?: number): Product[] {
  if (!topN || topN <= 0) return products;
  return [...products].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).slice(0, topN);
}

export function buildTextOverlay(config: ContentConfig): string {
  if (config.textOverlay?.trim()) return config.textOverlay.trim();
  if (config.topic?.trim()) return config.topic.trim();
  const products = selectTopN(config.products, config.topN);
  if (products.length === 0) return "";
  if (config.includeOrderInOverlay) {
    return products.map((product, index) => `${index + 1}. ${product.name}`).join("\n");
  }
  return products.map((product) => product.name).join("\n");
}

export function productImageUrls(products: Product[]): string[] {
  return products.map((product) => product.imageUrl);
}

export function validateAspectRatio(value: string): value is AspectRatio {
  return value === "9:16" || value === "1:1" || value === "16:9";
}

export function buildPayload(config: ContentConfig, overrides: Partial<ContentConfig> = {}): ContentConfig {
  const merged: ContentConfig = {
    ...config,
    ...overrides,
    products: overrides.products ?? config.products,
  };
  if (overrides.aspectRatio) merged.aspectRatio = overrides.aspectRatio;
  if (typeof overrides.kenBurns === "boolean") merged.kenBurns = overrides.kenBurns;
  return merged;
}
