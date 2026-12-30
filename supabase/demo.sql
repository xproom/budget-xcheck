-- =====================================================================
--  체험(demo) 권한 추가 (이미 운영 중인 DB에 한 번 실행, 여러 번 실행해도 안전)
--  * 체험 계정은 자기 등록 정보 한 줄만 읽을 수 있습니다.
--  * 검증 이력·오류·조치·원문 텍스트·샘플 PDF는 읽기도 쓰기도 막힙니다.
--  * 기존 담당자·관리자 권한과 저장된 자료는 바뀌지 않습니다.
--  실행한 뒤 관리자 모드 → 담당자 관리에서 해당 계정의 역할을 '체험'으로 바꾸세요.
-- =====================================================================
begin;

alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check check (role in ('member', 'admin', 'demo'));

create or replace function public.is_member()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.members where user_id = auth.uid() and role in ('member', 'admin'));
$$;

drop policy if exists members_select on public.members;
create policy members_select on public.members for select to authenticated
  using (public.is_member() or user_id = auth.uid());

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

commit;
