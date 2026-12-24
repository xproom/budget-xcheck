-- =====================================================================
--  검증 이력을 대시보드에서 다시 열 수 있도록 요약 항목 추가 (schema.sql 다음에 실행, 여러 번 실행해도 안전)
--  * runs: 정상·비교 제외 건수, 명세서·설명서 사업 수, 부산 양식 여부
--  * issues: 정책사업, 명세서·설명서 쪽 표시
--  오류가 난 사업의 원문 텍스트는 run_texts.sql의 표에 따로 저장합니다.
-- =====================================================================
alter table public.runs   add column if not exists ok_count   int;
alter table public.runs   add column if not exists skip_count int;
alter table public.runs   add column if not exists spec_count int;
alter table public.runs   add column if not exists desc_count int;
alter table public.runs   add column if not exists busan      boolean;
alter table public.issues add column if not exists policy     text;
alter table public.issues add column if not exists spec_page  text;
alter table public.issues add column if not exists desc_page  text;
