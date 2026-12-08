// Supabase 연결 설정
// - url, anonKey(공개 키)만 넣습니다. 공개 키는 웹에 노출되어도 되며, 접근은 DB의 RLS 규칙이 막습니다.
// - service_role 키(비밀 키)는 절대 넣지 마세요.
// - 비워 두면 '로컬 모드'로 동작합니다 (조치 메모가 이 브라우저에만 저장).
window.SB_CONFIG = {
  url: '',
  anonKey: ''
};
