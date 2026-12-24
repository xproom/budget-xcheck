-- =====================================================================
--  검증 이력에서도 명세서·설명서 비교문을 볼 수 있도록 '오류가 난 사업'의 원문 텍스트를 저장
--  (schema.sql, history.sql 다음에 실행, 여러 번 실행해도 안전)
--  * 정상·비교 제외 사업의 텍스트와 PDF 파일은 저장하지 않습니다.
--  * 등록 담당자(members)만 읽고 쓸 수 있습니다. 이력(runs)을 지우면 함께 지워집니다.
-- =====================================================================
create table if not exists public.run_texts (
  dataset_hash text not null references public.runs(dataset_hash) on delete cascade,
  item_key     text not null,
  spec         jsonb,                               -- 명세서 쪽·예산액·원문 줄 (없는 사업이면 null)
  descr        jsonb,                               -- 설명서 쪽·예산안·원문 줄 (없는 사업이면 null)
  marks        jsonb not null default '{}'::jsonb,  -- 오류 id별 강조 위치
  note         text,
  primary key (dataset_hash, item_key)
);

-- 저장된 텍스트의 지문. 같은 결과를 다시 열 때 또 올리지 않기 위해 사용
alter table public.runs add column if not exists text_sig text;

alter table public.run_texts enable row level security;
drop policy if exists run_texts_select on public.run_texts;
drop policy if exists run_texts_insert on public.run_texts;
drop policy if exists run_texts_delete on public.run_texts;
create policy run_texts_select on public.run_texts for select to authenticated using (public.is_member());
create policy run_texts_insert on public.run_texts for insert to authenticated with check (public.is_member());
create policy run_texts_delete on public.run_texts for delete to authenticated using (public.is_member());

revoke all on public.run_texts from anon, authenticated;
grant select, insert, delete on public.run_texts to authenticated;
