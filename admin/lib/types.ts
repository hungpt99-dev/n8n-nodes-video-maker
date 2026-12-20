export type AspectRatio = '9:16' | '1:1' | '16:9';

export type TaskStatus = 'queued' | 'rendering' | 'done' | 'failed';

export type OutputFormat = 'mp4-h264' | 'mp4-h265' | 'webm';

export type Quality = 'low' | 'medium' | 'high';

export type SortBy = 'input' | 'name' | 'link';

export interface ProductInput {
  name: string;
  imageUrl: string;
  productLink?: string;
}

export interface WatermarkOptions {
  enabled: boolean;
  url?: string;
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  opacity: number;
  scale: number;
}

export interface TextOverlayOptions {
  enabled: boolean;
  text?: string;
  fontSize: number;
  fontColor: string;
  position: 'top-center' | 'bottom-center';
}

export interface TaskOptions {
  aspectRatio: AspectRatio;
  kenBurns: boolean;
  audioUrl?: string | null;
  defaultImageDuration: number;
  transitionDuration: number;
  outputFormat: OutputFormat;
  quality: Quality;
  fps: number;
  watermark: WatermarkOptions;
  textOverlay: TextOverlayOptions;
  order: {
    topN: number | null;
    sortBy: SortBy;
  };
}

export interface TaskRecord {
  id: string;
  status: TaskStatus;
  products: ProductInput[];
  topic?: string;
  options: TaskOptions;
  n8nTaskId?: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
  source?: 'n8n' | 'store';
  n8nReachable?: boolean;
  publish?: {
    platform: string;
    status: string;
    at: string;
    result?: unknown;
  };
}

export interface CreateTaskPayload {
  products: ProductInput[];
  topic?: string;
  aspectRatio: AspectRatio;
  kenBurns: boolean;
  audioUrl?: string;
  defaultImageDuration?: number;
  transitionDuration?: number;
  outputFormat?: OutputFormat;
  quality?: Quality;
  fps?: number;
  watermark?: Partial<WatermarkOptions>;
  textOverlay?: Partial<TextOverlayOptions>;
  order?: { topN?: number | null; sortBy?: SortBy };
  requestId?: string;
}

export interface TaskStatusResponse {
  taskId: string;
  status: TaskStatus;
  videoUrl?: string;
  error?: string;
}

export interface PublishPayload {
  taskId: string;
  description?: string;
  privacy?: 'public' | 'friends' | 'self';
  scheduleTime?: string | null;
  platform?: string;
}

export interface TtsResult {
  audioUrl: string;
  provider: string;
  filename: string;
  bytes: number;
}
