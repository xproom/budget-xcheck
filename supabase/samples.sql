-- =====================================================================
--  샘플 원문 비공개 저장소 (schema.sql, admin.sql 다음에 실행, 여러 번 실행해도 안전)
--  * 'samples' 버킷은 공개하지 않습니다. 등록 담당자만 읽고(서명된 임시 주소), 관리자만 올리고 지울 수 있습니다.
--  * 넣을 파일: sample-result.json, spec_2-1.pdf, spec_2-2.pdf, desc_2-1.pdf, desc_2-2.pdf
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('samples', 'samples', false, 52428800, array['application/pdf', 'application/json'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists samples_member_read  on storage.objects;
drop policy if exists samples_admin_insert on storage.objects;
drop policy if exists samples_admin_update on storage.objects;
drop policy if exists samples_admin_delete on storage.objects;

create policy samples_member_read on storage.objects for select to authenticated
  using (bucket_id = 'samples' and public.is_member());
create policy samples_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'samples' and public.is_admin());
create policy samples_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'samples' and public.is_admin()) with check (bucket_id = 'samples' and public.is_admin());
create policy samples_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'samples' and public.is_admin());
