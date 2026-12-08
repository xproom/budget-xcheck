# 예산안 교차검증 대시보드

예산명세서 PDF와 사업설명서 PDF를 올리면 두 문서의 예산액·단위·산출기초·사업명/편성목을 자동으로 대조해 오류를 보여 주는 웹 페이지입니다.

- PDF는 브라우저 안에서만 읽으며 서버로 보내지 않습니다.
- `samples/`에는 2027년도 본예산안 사업명세서(2-1·2-2, 디지털미래교육과 발췌본)와 주요사업설명서(2-1·2-2) 원문 PDF가 있습니다. 화면의 ‘이 4개 파일로 바로 검증’으로 바로 시험할 수 있습니다. ‘샘플 데이터로 미리보기’의 20개 사업은 가상 데이터입니다.

## 구성

| 파일 | 내용 |
|---|---|
| `index.html` | 대시보드 전체 (파싱·검증·차트·내보내기) |
| `config.js` | Supabase 주소·공개 키. 비워 두면 로컬 모드(메모가 브라우저에만 저장) |
| `supabase/schema.sql` | 표·접근 권한(RLS)·실시간 설정 |

## Supabase 연결

1. Supabase에서 새 프로젝트 생성 (지역: Seoul)
2. SQL Editor에서 `supabase/schema.sql` 실행
3. Authentication → Users → Add user 로 담당자 계정 생성 후, `schema.sql` 맨 아래 예시대로 `members`에 등록
4. Project Settings → API의 Project URL과 `anon` 공개 키를 `config.js`에 입력 (`service_role` 키는 넣지 않음)

등록 담당자로 로그인하면, 업로드한 PDF의 조치 상태·메모가 담당자끼리 실시간으로 공유됩니다. 샘플 데이터의 메모는 공유되지 않습니다.
