import type { ContentConfig, Project } from "./types";
import { buildPayload } from "./products";

const OVERRIDE_KEYS = [
  "topic",
  "products",
  "aspectRatio",
  "kenBurns",
  "voiceStyle",
  "scriptPrompt",
  "watermarkEnabled",
  "watermarkUrl",
  "textOverlayEnabled",
  "textOverlay",
  "audioUrl",
  "topN",
  "includeOrderInOverlay",
  "defaultImageDuration",
  "transition",
  "transitionDuration",
] as const satisfies readonly (keyof ContentConfig)[];

export function mergeProjectConfig(
  project: Project,
  overrides: Record<string, unknown> = {}
): ContentConfig {
  const clean: Partial<ContentConfig> = {};
  for (const key of OVERRIDE_KEYS) {
    if (overrides[key] !== undefined) {
      (clean as Record<string, unknown>)[key] = overrides[key];
    }
  }
  return buildPayload(project.content_config, clean);
}
