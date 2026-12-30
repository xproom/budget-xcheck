-- =====================================================================
--  관리자 모드용 함수 (schema.sql 다음에 실행, 여러 번 실행해도 안전)
--  * members.role = 'admin' 인 담당자만 호출할 수 있습니다 (함수 안에서 확인).
--  * 웹 화면은 이 함수들로만 담당자를 등록·변경·해제합니다 (members 표에 직접 쓰기 권한은 주지 않음).
-- =====================================================================

-- 현재 로그인한 사람이 관리자인지
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.members where user_id = auth.uid() and role = 'admin');
$$;

-- 가입한 계정 전체 + 담당자 등록 정보 (미등록 계정은 name·role이 비어 있음)
create or replace function public.admin_list_users()
returns table (user_id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz,
               confirmed boolean, name text, dept text, role text)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at, (u.email_confirmed_at is not null),
           m.name, m.dept, m.role
      from auth.users u
      left join public.members m on m.user_id = u.id
     order by (m.user_id is null) desc, m.role nulls first, u.email;
end $$;

-- 담당자 등록·수정 (이름·부서·역할)
create or replace function public.admin_set_member(p_user_id uuid, p_name text, p_dept text, p_role text)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다' using errcode = '42501';
  end if;
  if p_role not in ('member', 'admin', 'demo') then
    raise exception '역할은 담당자(member)·관리자(admin)·체험(demo)만 가능합니다';
  end if;
  if coalesce(btrim(p_name), '') = '' then
    raise exception '이름을 입력해 주세요';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception '가입한 계정이 아닙니다';
  end if;
  if p_user_id = auth.uid() and p_role <> 'admin' then
    raise exception '자기 자신의 관리자 권한은 해제할 수 없습니다';
  end if;
  insert into public.members (user_id, name, dept, role)
  values (p_user_id, btrim(p_name), nullif(btrim(coalesce(p_dept, '')), ''), p_role)
  on conflict (user_id) do update set name = excluded.name, dept = excluded.dept, role = excluded.role;
end $$;

-- 담당자 해제 (계정은 남고 공유 권한만 없어짐)
create or replace function public.admin_remove_member(p_user_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception '자기 자신은 해제할 수 없습니다';
  end if;
  delete from public.members where user_id = p_user_id;
end $$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_member(uuid, text, text, text) from public, anon;
revoke all on function public.admin_remove_member(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_member(uuid, text, text, text) to authenticated;
grant execute on function public.admin_remove_member(uuid) to authenticated;
