-- =====================================================================
--  예산안 교차검증 대시보드 · Supabase 설정 SQL
--  사용법: Supabase 대시보드 → SQL Editor → 이 파일 전체를 붙여넣고 Run
--  여러 번 실행해도 안전하도록 작성했습니다.
--
--  원칙
--   * PDF 원본은 저장하지 않습니다 (브라우저 안에서만 처리). 오류가 난 사업의 원문 텍스트는 run_texts.sql 참고.
--   * members 표에 등록된 담당자만 읽고 쓸 수 있습니다 (로그인하지 않은 사용자는 아무것도 못 봄).
--   * 담당자 등록·삭제는 대시보드(관리자)에서만 합니다. 웹 화면에서는 불가.
-- =====================================================================

-- 1) 담당자 명단 -------------------------------------------------------
create table if not exists public.members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text not null,
  dept       text,
  role       text not null default 'member' check (role in ('member','admin','demo')),
  created_at timestamptz not null default now()
);

-- 현재 로그인한 사람이 등록 담당자인지 (RLS 정책에서 사용). 체험(demo) 계정은 담당자로 보지 않음
create or replace function public.is_member()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.members where user_id = auth.uid() and role in ('member', 'admin'));
$$;
revoke all on function public.is_member() from public;
grant execute on function public.is_member() to authenticated;

-- 2) 검증 실행 이력 (PDF 내용 해시 단위) ----------------------------------
create table if not exists public.runs (
  dataset_hash  text primary key,
  label         text,
  spec_name     text,
  desc_name     text,
  item_count    int,
  issue_count   int,
  severe_count  int,
  created_by    uuid references auth.users(id) default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 3) 검증에서 나온 오류 목록 ---------------------------------------------
create table if not exists public.issues (
  dataset_hash text not null references public.runs(dataset_hash) on delete cascade,
  issue_key    text not null,
  dept         text,
  item_name    text,
  item_code    text,
  type         text,
  sev          text,
  title        text,
  spec_text    text,
  desc_text    text,
  reason       text,
  diff_won     numeric,
  primary key (dataset_hash, issue_key)
);

-- 4) 담당자 조치 상태 · 메모 ---------------------------------------------
create table if not exists public.actions (
  dataset_hash    text not null,
  issue_key       text not null,
  status          text not null default 'none' check (status in ('none','checking','fixed','nofix')),
  memo            text not null default '',
  updated_by      uuid not null references auth.users(id) default auth.uid(),
  updated_by_name text,
  updated_at      timestamptz not null default now(),
  primary key (dataset_hash, issue_key)
);

-- 5) 접근 권한 (RLS) ---------------------------------------------------
alter table public.members enable row level security;
alter table public.runs    enable row level security;
alter table public.issues  enable row level security;
alter table public.actions enable row level security;

drop policy if exists members_select on public.members;
create policy members_select on public.members for select to authenticated
  using (public.is_member() or user_id = auth.uid());   -- 체험 계정은 자기 등록 정보만

drop policy if exists runs_select on public.runs;
drop policy if exists runs_insert on public.runs;
drop policy if exists runs_update on public.runs;
create policy runs_select on public.runs for select to authenticated using (public.is_member());
create policy runs_insert on public.runs for insert to authenticated with check (public.is_member());
create policy runs_update on public.runs for update to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists issues_select on public.issues;
drop policy if exists issues_insert on public.issues;
drop policy if exists issues_delete on public.issues;
create policy issues_select on public.issues for select to authenticated using (public.is_member());
create policy issues_insert on public.issues for insert to authenticated with check (public.is_member());
create policy issues_delete on public.issues for delete to authenticated using (public.is_member());

drop policy if exists actions_select on public.actions;
drop policy if exists actions_insert on public.actions;
drop policy if exists actions_update on public.actions;
create policy actions_select on public.actions for select to authenticated using (public.is_member());
create policy actions_insert on public.actions for insert to authenticated
  with check (public.is_member() and updated_by = auth.uid());
create policy actions_update on public.actions for update to authenticated
  using (public.is_member()) with check (public.is_member() and updated_by = auth.uid());

-- 로그인하지 않은 사용자(anon)에게는 표 권한 자체를 주지 않음
revoke all on public.members, public.runs, public.issues, public.actions from anon;
grant select on public.members to authenticated;
grant select, insert, update on public.runs to authenticated;
grant select, insert, delete on public.issues to authenticated;
grant select, insert, update on public.actions to authenticated;

-- 6) 실시간 공유 (다른 담당자의 조치·메모가 바로 보이도록) ----------------
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'actions') then
    alter publication supabase_realtime add table public.actions;
  end if;
end $$;

-- =====================================================================
--  담당자 등록 방법
--   1. Authentication → Users → "Add user" 로 이메일·비밀번호 계정 생성
--   2. 아래 문장의 이메일·이름·부서를 바꿔 SQL Editor에서 실행
--
--  insert into public.members (user_id, name, dept, role)
--  select id, '홍길동', '예산과', 'admin' from auth.users where email = 'someone@example.com';
--
--  담당자 해제:  delete from public.members where user_id = (select id from auth.users where email = '...');
-- =====================================================================
