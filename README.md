# 예산안 교차검증 대시보드

예산명세서 PDF와 사업설명서 PDF를 올리면 두 문서의 예산액·단위·산출기초·사업명/편성목을 자동으로 대조해 오류를 보여 주는 웹 페이지입니다.

- PDF 파일은 브라우저 안에서만 읽으며 서버에 저장하지 않습니다. 다만 검증 이력에서 비교문을 볼 수 있도록, 오류가 난 사업의 원문 텍스트는 Supabase에 저장하며 등록 담당자만 볼 수 있습니다.
- **접근 제한:** 관리자가 등록한 담당자만 로그인해서 화면을 볼 수 있습니다. 샘플 원문 PDF 4개와 미리 계산한 결과(`sample-result.json`)는 공개 저장소(GitHub)에 두지 않고 Supabase 비공개 저장소 `samples`에 두며, 담당자에게만 6시간짜리 임시 주소로 내려줍니다. 관리자는 **관리자 모드 → 샘플 원문** 탭에서 파일을 올리거나 바꿉니다. 원문 PDF를 올리면 브라우저가 저장소의 PDF 4개로 바로 다시 검증해 결과 파일까지 새로 만들어 올립니다. 파서를 고친 뒤에는 같은 탭의 **결과 다시 만들기**를 누르면 됩니다(`node tools/build-sample.js <추출 텍스트 폴더>`로 만들어 올려도 같은 결과). 결과 파일을 못 읽으면 내장 가상 데이터 20건으로 대신 표시합니다.

## 구성

| 파일 | 내용 |
|---|---|
| `index.html` | 대시보드 전체 (파싱·검증·차트·내보내기) |
| `config.js` | Supabase 주소·공개 키. 비워 두면 로컬 모드(메모가 브라우저에만 저장) |
| `supabase/schema.sql` | 표·접근 권한(RLS)·실시간 설정 |
| `supabase/admin.sql` | 관리자 모드용 함수 (담당자 등록·역할 변경·해제) |
| `supabase/samples.sql` | 샘플 원문 비공개 저장소 (담당자만 읽기, 관리자만 올리기) |
| `supabase/history.sql` | 검증 이력을 대시보드에서 다시 열기 위한 요약 항목(정상·제외 건수, 정책사업, 쪽 표시) |
| `supabase/demo.sql` | 이미 쓰던 DB에 체험 권한 추가 (가상 데이터만 보기, 저장·원문·이력 차단) |
| `supabase/run_texts.sql` | 검증 이력에서 비교문을 보기 위한 오류 사업의 원문 텍스트 표 (담당자만 읽고 쓰기) |

## Supabase 연결

1. Supabase에서 새 프로젝트 생성 (지역: Seoul)
2. SQL Editor에서 `supabase/schema.sql` 실행
3. 이어서 `supabase/admin.sql`, `supabase/samples.sql`, `supabase/history.sql`, `supabase/run_texts.sql` 실행 (관리자 모드·샘플 비공개 저장소)
4. Authentication → Users → Add user 로 계정 생성 후, 첫 관리자 1명만 `schema.sql` 맨 아래 예시대로 `members`에 `role = 'admin'`으로 등록
5. 그다음부터는 관리자로 로그인 → 상단 **관리자 모드**에서 담당자를 등록·변경·해제
6. Project Settings → API의 Project URL과 `anon` 공개 키를 `config.js`에 입력 (`service_role` 키는 넣지 않음)

등록 담당자만 로그인해서 쓸 수 있고, 업로드한 PDF의 조치 상태·메모가 담당자끼리 실시간으로 공유됩니다. Supabase → Authentication → Sign In / Providers에서 **Allow new users to sign up**을 꺼 두면 관리자가 만든 계정만 존재하게 됩니다.
