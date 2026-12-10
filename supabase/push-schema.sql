-- ============================================================
-- 2026 SPLASH — 웹 푸시(Web Push) 테이블
-- 2026-12-10 Supabase `Swim 2026`(rkucqeuevixxmhxnvbtk)에 적용 완료.
-- 기존 테이블은 건드리지 않고 추가만 합니다.
-- ============================================================

create extension if not exists "pgcrypto";

-- 1. 브라우저 푸시 구독 (기기별 1행, endpoint 기준 unique)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id);

-- 2. VAPID 키 쌍 (단일 행)
--    Vercel 환경변수(NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)가 있으면 그쪽이 우선이고,
--    없을 때 서버가 이 행을 읽습니다. 값은 service_role만 읽을 수 있습니다(RLS + 정책 없음).
create table if not exists public.push_vapid_keys (
  id integer primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);

-- 3. 두 테이블 모두 RLS를 켜고 정책은 두지 않는다 → anon 키로는 접근 불가, 서버(service_role)만 접근
alter table public.push_subscriptions enable row level security;
alter table public.push_vapid_keys enable row level security;
