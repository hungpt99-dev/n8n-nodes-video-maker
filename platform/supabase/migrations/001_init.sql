-- Video Maker Platform: initial Supabase schema
-- Run in the Supabase SQL editor (or via supabase db push) after creating the project.
-- The app uses the service role server-side; RLS is enabled for direct client access.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profiles (mirrored from auth.users; first user becomes admin)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'member' check (role in ('admin', 'member')),
  notifications jsonb not null default '{
    "emailAddress": null,
    "notifyOnReview": true,
    "notifyOnPublish": true
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  n8n_workflow_id text check (n8n_workflow_id is null or char_length(n8n_workflow_id) <= 200),
  n8n_workflow_url text check (n8n_workflow_url is null or n8n_workflow_url ~ '^https?://'),
  schedule_cron text not null,
  timezone text not null,
  content_config jsonb not null default '{}'::jsonb,
  publish_targets jsonb not null default '[]'::jsonb,
  approval_policy text not null default 'manual' check (approval_policy in ('auto', 'manual')),
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  owner_id uuid references auth.users(id) on delete set null,
  last_run_at timestamptz,
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

create index if not exists projects_owner_idx on public.projects (owner_id);
create index if not exists projects_status_idx on public.projects (status);

-- ---------------------------------------------------------------------------
-- Project membership
-- ---------------------------------------------------------------------------
create table if not exists public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'reviewer' check (role in ('owner', 'editor', 'reviewer', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index if not exists project_members_user_idx on public.project_members (user_id);

-- ---------------------------------------------------------------------------
-- Per-project API keys for n8n callbacks
-- ---------------------------------------------------------------------------
create table if not exists public.project_api_keys (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null default 'n8n',
  key_hash text not null unique,
  key_prefix text not null,
  created_by uuid references auth.users(id) on delete set null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists project_api_keys_project_idx on public.project_api_keys (project_id);

-- ---------------------------------------------------------------------------
-- Tasks (video jobs)
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  status text not null default 'queued' check (
    status in ('queued', 'rendering', 'awaiting_review', 'approved', 'rejected', 'published', 'failed')
  ),
  payload jsonb not null default '{}'::jsonb,
  publish_targets jsonb not null default '[]'::jsonb,
  video_url text,
  thumbnail_url text,
  error text,
  n8n_task_id text,
  attempts integer not null default 0,
  started_at timestamptz,
  published_at timestamptz,
  publish_results jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

create index if not exists tasks_project_status_created_idx
  on public.tasks (project_id, status, created_at desc);
create index if not exists tasks_created_idx on public.tasks (created_at desc);

-- ---------------------------------------------------------------------------
-- Approvals
-- ---------------------------------------------------------------------------
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  reviewer_id uuid references auth.users(id) on delete set null,
  decision text not null check (decision in ('approve', 'reject', 'edit')),
  notes text,
  edited_config jsonb,
  created_at timestamptz not null default now()
);

create index if not exists approvals_task_idx on public.approvals (task_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  actor uuid references auth.users(id) on delete set null,
  action text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_project_created_idx
  on public.audit_logs (project_id, created_at desc);
create index if not exists audit_task_created_idx
  on public.audit_logs (task_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Global settings (key/value)
-- ---------------------------------------------------------------------------
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Updated_at trigger for settings
-- ---------------------------------------------------------------------------
drop trigger if exists settings_set_updated_at on public.settings;
create trigger settings_set_updated_at
before update on public.settings
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Auto-create a profile when a Supabase user signs up.
-- The first user is admin; everyone else is a member.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_role text;
begin
  select case when count(*) = 0 then 'admin' else 'member' end
    into new_role
    from public.profiles;

  insert into public.profiles (id, email, role)
  values (new.id, new.email, new_role)
  on conflict (id) do update set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row level security (the app uses the service role server-side).
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_api_keys enable row level security;
alter table public.tasks enable row level security;
alter table public.approvals enable row level security;
alter table public.audit_logs enable row level security;
alter table public.settings enable row level security;

-- Profiles: users can read/update their own row.
create policy profiles_self_select on public.profiles
for select to authenticated using (id = auth.uid());
create policy profiles_self_update on public.profiles
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Projects: members can read; owners/editors can modify.
create policy projects_member_select on public.projects
for select to authenticated
using (exists (
  select 1 from public.project_members pm
  where pm.project_id = projects.id and pm.user_id = auth.uid()
));
create policy projects_owner_editor_update on public.projects
for update to authenticated
using (exists (
  select 1 from public.project_members pm
  where pm.project_id = projects.id
    and pm.user_id = auth.uid()
    and pm.role in ('owner', 'editor')
))
with check (exists (
  select 1 from public.project_members pm
  where pm.project_id = projects.id
    and pm.user_id = auth.uid()
    and pm.role in ('owner', 'editor')
));
create policy projects_owner_delete on public.projects
for delete to authenticated
using (exists (
  select 1 from public.project_members pm
  where pm.project_id = projects.id
    and pm.user_id = auth.uid()
    and pm.role = 'owner'
));

-- Members: users can read their own memberships and add themselves only as reviewer.
create policy members_self_select on public.project_members
for select to authenticated using (user_id = auth.uid());
create policy members_self_insert on public.project_members
for insert to authenticated
with check (user_id = auth.uid() and role = 'reviewer');

-- Tasks: members can read; owners/editors/reviewers can update status.
create policy tasks_member_select on public.tasks
for select to authenticated
using (exists (
  select 1 from public.project_members pm
  where pm.project_id = tasks.project_id and pm.user_id = auth.uid()
));
create policy tasks_owner_editor_reviewer_update on public.tasks
for update to authenticated
using (exists (
  select 1 from public.project_members pm
  where pm.project_id = tasks.project_id
    and pm.user_id = auth.uid()
    and pm.role in ('owner', 'editor', 'reviewer')
))
with check (exists (
  select 1 from public.project_members pm
  where pm.project_id = tasks.project_id
    and pm.user_id = auth.uid()
    and pm.role in ('owner', 'editor', 'reviewer')
));

-- Approvals: members can read; reviewers/owners/editors can insert.
create policy approvals_member_select on public.approvals
for select to authenticated
using (exists (
  select 1
  from public.tasks t
  join public.project_members pm on pm.project_id = t.project_id
  where t.id = approvals.task_id and pm.user_id = auth.uid()
));
create policy approvals_reviewer_insert on public.approvals
for insert to authenticated
with check (exists (
  select 1
  from public.tasks t
  join public.project_members pm on pm.project_id = t.project_id
  where t.id = approvals.task_id
    and pm.user_id = auth.uid()
    and pm.role in ('owner', 'editor', 'reviewer')
));

-- Audit: members can read their project's audit log.
create policy audit_member_select on public.audit_logs
for select to authenticated
using (exists (
  select 1 from public.project_members pm
  where pm.project_id = audit_logs.project_id and pm.user_id = auth.uid()
));

-- Settings and API keys are server-only (service role); no client policies.
-- Storage buckets used by the app for generated videos and covers.
insert into storage.buckets (id, name, public)
values ('videos', 'videos', true), ('thumbnails', 'thumbnails', true)
on conflict (id) do update set public = excluded.public;
