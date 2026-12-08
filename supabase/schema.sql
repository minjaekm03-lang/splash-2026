-- ============================================================
-- 2026 LAST LAP (수영모임 송년회 어워즈) — Supabase PostgreSQL Schema
-- Supabase Dashboard > SQL Editor에 그대로 붙여넣고 Run 해주세요!
-- ============================================================

create extension if not exists "pgcrypto";

-- 1. 회원 테이블 (ALLOWED_MEMBERS 화이트리스트 기반)
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  pin_hash text not null,
  nickname text not null unique,
  nickname_emoji text not null default '🦦',
  nickname_locked boolean not null default false,
  is_admin boolean not null default false,
  profile_completed boolean not null default false,
  mbti text not null default '',
  age text not null default '',
  favorite_pool text not null default '',
  current_obsession text not null default '',
  goal_2027 text not null default '',
  card_theme integer not null default 0,
  created_at timestamptz not null default now()
);

-- 2. 앱 전역 설정 (단일 행 id=1)
create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  voting_closed boolean not null default false,
  results_revealed boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, voting_closed, results_revealed)
values (1, false, false)
on conflict (id) do nothing;

-- 3. 송년회 어워즈 질문 테이블
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  order_index integer not null,
  text text not null,
  tag text not null default 'AWARD',
  question_type text not null default 'member' check (question_type in ('member', 'free')),
  placeholder text not null default '이유를 간단하게 적어주세요!',
  theme_index integer not null default 0,
  created_at timestamptz not null default now()
);

-- 4. 투표 응답 테이블 (질문당 1인 1표, 수정 가능)
create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  voter_id uuid not null references public.users(id) on delete cascade,
  target_name text,
  reason text not null default '',
  updated_at timestamptz not null default now(),
  unique(question_id, voter_id)
);

-- 5. 익명 게시판 글 테이블
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.users(id) on delete cascade,
  author_nickname text not null,
  author_emoji text not null default '🦦',
  title text not null,
  content text not null,
  likes text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- 6. 익명 게시판 댓글 & 대댓글 테이블
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  author_id uuid not null references public.users(id) on delete cascade,
  author_nickname text not null,
  author_emoji text not null default '🦦',
  content text not null,
  created_at timestamptz not null default now()
);

-- 7. 익명 쪽지 대화방 (보내는 사람은 실명 선택 -> 받는 사람은 익명으로 확인)
create table if not exists public.threads (
  id uuid primary key default gen_random_uuid(),
  initiator_id uuid not null references public.users(id) on delete cascade,
  initiator_nickname text not null,
  initiator_emoji text not null default '🦦',
  recipient_name text not null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(initiator_id, recipient_name)
);

-- 8. 익명 쪽지 메시지 (카톡형 채팅)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  sender_id uuid not null references public.users(id) on delete cascade,
  sender_role text not null check (sender_role in ('initiator', 'recipient')),
  content text not null,
  created_at timestamptz not null default now()
);

-- 9. 익명 롤링페이퍼 테이블
create table if not exists public.rolling_papers (
  id uuid primary key default gen_random_uuid(),
  target_name text not null,
  author_id uuid not null references public.users(id) on delete cascade,
  content text not null,
  color_index integer not null default 0,
  created_at timestamptz not null default now()
);

-- 10. 마니또 배정 테이블 (15명 전원 1:1 중복 불가 / 본인 배정 불가)
create table if not exists public.manito_assignments (
  giver_name text primary key,
  receiver_name text not null unique,
  revealed boolean not null default false,
  created_at timestamptz not null default now(),
  check (giver_name <> receiver_name)
);

-- 성능 인덱스
create index if not exists idx_votes_question on public.votes(question_id);
create index if not exists idx_votes_voter on public.votes(voter_id);
create index if not exists idx_comments_post on public.comments(post_id);
create index if not exists idx_threads_recipient on public.threads(recipient_name);
create index if not exists idx_threads_initiator on public.threads(initiator_id);
create index if not exists idx_messages_thread on public.messages(thread_id, created_at);
create index if not exists idx_rolling_papers_target on public.rolling_papers(target_name, created_at);

-- 서버(API Route)에서 Service Role Key로만 접근하므로 RLS 활성화 (외부 직접 접근 차단)
alter table public.users enable row level security;
alter table public.app_settings enable row level security;
alter table public.questions enable row level security;
alter table public.votes enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.threads enable row level security;
alter table public.messages enable row level security;
alter table public.rolling_papers enable row level security;
alter table public.manito_assignments enable row level security;

-- 서버(service_role) 접근 권한 부여 (Supabase 신규 프로젝트 기본 설정 대응)
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
