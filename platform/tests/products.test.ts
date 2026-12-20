import { describe, expect, it } from "vitest";
import {
  ProductInputError,
  buildTextOverlay,
  parseProducts,
  selectTopN,
  serializeProducts,
} from "@/lib/products";

describe("products", () => {
  it("parses name | image | affiliate and preserves order", () => {
    const products = parseProducts("Áo | https://x.com/a.jpg | https://shop/a\nQuạt | https://x.com/b.jpg");
    expect(products).toHaveLength(2);
    expect(products[0]).toMatchObject({
      name: "Áo",
      imageUrl: "https://x.com/a.jpg",
      productLink: "https://shop/a",
      order: 1,
    });
    expect(products[1].productLink).toBeUndefined();
  });

  it("rejects malformed lines and non-http URLs", () => {
    expect(() => parseProducts("Không đủ cột")).toThrow(ProductInputError);
    expect(() => parseProducts("A | javascript:alert(1)")).toThrow(ProductInputError);
    expect(() => parseProducts("")).toThrow(ProductInputError);
  });

  it("serializes and applies top-N in order", () => {
    const products = parseProducts("B | https://x/b.jpg\nA | https://x/a.jpg\nC | https://x/c.jpg");
    expect(serializeProducts(products)).toContain("B | https://x/b.jpg");
    expect(selectTopN(products, 2).map((p) => p.name)).toEqual(["B", "A"]);
    expect(
      buildTextOverlay({
        products,
        aspectRatio: "9:16",
        kenBurns: false,
        topN: 2,
        includeOrderInOverlay: true,
      })
    ).toBe("1. B\n2. A");
    expect(
      buildTextOverlay({
        products,
        aspectRatio: "9:16",
        kenBurns: false,
        topic: "Khỏe đẹp",
      })
    ).toBe("Khỏe đẹp");
  });
});
