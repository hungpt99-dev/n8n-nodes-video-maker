import { describe, expect, it } from "vitest";
import { generateApiKey, hashApiKey, keyPrefix, safeCompare } from "@/lib/api-key";

describe("api keys", () => {
  it("hashes keys and exposes only a prefix", () => {
    const key = generateApiKey();
    expect(key.startsWith("vmk_")).toBe(true);
    expect(keyPrefix(key)).toBe(key.slice(0, 12));
    expect(hashApiKey(key)).toHaveLength(64);
    expect(safeCompare(hashApiKey(key), hashApiKey(key))).toBe(true);
    expect(safeCompare(hashApiKey(key), "deadbeef")).toBe(false);
  });
});
