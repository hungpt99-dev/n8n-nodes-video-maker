-- Demo seed for the Video Maker Platform.
-- 1) Create a Supabase Auth user (Dashboard > Authentication > Users, or Admin API).
-- 2) Replace demo_user_id below with that user's UUID (or keep the placeholder only if
--    the user already exists with this ID).
-- 3) Run this file after supabase/migrations/001_init.sql.
--
-- The seed is idempotent: it skips the project if the ID already exists.

do $$
declare
  demo_user_id uuid := '11111111-1111-1111-1111-111111111111';
begin
  if not exists (select 1 from auth.users where id = demo_user_id) then
    raise notice
      'Demo user % not found. Create that auth user or replace demo_user_id, then rerun the seed.',
      demo_user_id;
  else
  insert into public.profiles (id, email, role)
  values (demo_user_id, 'demo@example.com', 'admin')
  on conflict (id) do update set role = 'admin';

  insert into public.projects (
    id,
    name,
    description,
    n8n_workflow_id,
    n8n_workflow_url,
    schedule_cron,
    timezone,
    content_config,
    publish_targets,
    approval_policy,
    status,
    owner_id
  )
  values (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'Demo — Video dạng slideshow',
    'Dự án mẫu để thử lịch chạy, duyệt thủ công và đăng tải.',
    null,
    null,
    '0 9 * * 1,3,5',
    'Asia/Ho_Chi_Minh',
    '{
      "topic": "Giới thiệu 3 món ăn Việt Nam",
      "products": [
        {"name": "Phở bò", "imageUrl": "https://example.com/pho.jpg", "productLink": "https://example.com/pho", "order": 1},
        {"name": "Bún chả", "imageUrl": "https://example.com/bun-cha.jpg", "productLink": "https://example.com/bun-cha", "order": 2},
        {"name": "Bò lúc lắc", "imageUrl": "https://example.com/bo-luc-lac.jpg", "productLink": "https://example.com/bo-luc-lac", "order": 3}
      ],
      "aspectRatio": "9:16",
      "kenBurns": true,
      "voiceStyle": "nam-kind",
      "watermarkEnabled": false,
      "textOverlayEnabled": true,
      "textOverlay": "Top 3 món ăn Việt Nam",
      "defaultImageDuration": 3,
      "transition": "fade",
      "transitionDuration": 0.5
    }'::jsonb,
    '[
      {"type": "tiktok", "enabled": true, "accountId": "@demo"},
      {"type": "youtube", "enabled": false, "accountId": ""}
    ]'::jsonb,
    'manual',
    'active',
    demo_user_id
  )
  on conflict (id) do nothing;

  insert into public.project_members (project_id, user_id, role)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', demo_user_id, 'owner')
  on conflict (project_id, user_id) do update set role = 'owner';
  end if;
end;
$$;
