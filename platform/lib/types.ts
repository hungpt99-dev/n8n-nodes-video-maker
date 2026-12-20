export type ProjectStatus = "active" | "paused" | "archived";
export type TaskStatus =
  | "queued"
  | "rendering"
  | "awaiting_review"
  | "approved"
  | "rejected"
  | "published"
  | "failed";
export type ApprovalDecision = "approve" | "reject" | "edit";
export type ApprovalPolicy = "auto" | "manual";
export type MemberRole = "owner" | "editor" | "reviewer" | "viewer";
export type AspectRatio = "9:16" | "1:1" | "16:9";
export type PublishTargetType = "tiktok" | "youtube";

export interface Product {
  name: string;
  imageUrl: string;
  productLink?: string;
  order?: number;
}

export interface ContentConfig {
  topic?: string;
  products: Product[];
  aspectRatio: AspectRatio;
  kenBurns: boolean;
  voiceStyle?: string;
  scriptPrompt?: string;
  watermarkEnabled?: boolean;
  watermarkUrl?: string;
  textOverlayEnabled?: boolean;
  textOverlay?: string;
  audioUrl?: string;
  topN?: number;
  includeOrderInOverlay?: boolean;
  defaultImageDuration?: number;
  transition?: "none" | "fade" | "dissolve";
  transitionDuration?: number;
}

export interface PublishTarget {
  type: PublishTargetType;
  accountId?: string;
  enabled?: boolean;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  n8n_workflow_id: string | null;
  n8n_workflow_url: string | null;
  schedule_cron: string;
  timezone: string;
  content_config: ContentConfig;
  publish_targets: PublishTarget[];
  approval_policy: ApprovalPolicy;
  status: ProjectStatus;
  owner_id: string | null;
  last_run_at: string | null;
  next_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  project_id: string;
  status: TaskStatus;
  payload: Record<string, unknown>;
  n8n_task_id: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
  error: string | null;
  attempts: number;
  publish_targets: PublishTarget[] | null;
  publish_results: unknown | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  published_at: string | null;
}

export interface Approval {
  id: string;
  task_id: string;
  reviewer_id: string | null;
  decision: ApprovalDecision;
  notes: string | null;
  edited_config: ContentConfig | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  project_id: string | null;
  task_id: string | null;
  actor: string | null;
  actor_email: string | null;
  action: string;
  meta: Record<string, unknown> | null;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  role: "admin" | "reviewer" | "member";
  notifications: {
    email?: boolean;
    telegram?: boolean;
    onReview?: boolean;
    onPublish?: boolean;
    emailAddress?: string;
    telegramChatId?: string;
  };
  created_at: string;
}

export interface ProjectApiKey {
  id: string;
  project_id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface Member {
  project_id: string;
  user_id: string;
  role: MemberRole;
  created_at: string;
}

export interface TaskWithProject extends Task {
  projects: Project | null;
}

export interface ProjectStats {
  total: number;
  queued: number;
  rendering: number;
  awaitingReview: number;
  approved: number;
  rejected: number;
  published: number;
  failed: number;
  lastRunAt: string | null;
  nextRunAt: string | null;
  successRate: number;
}
