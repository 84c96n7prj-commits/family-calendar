// ============================================================
// 여기 두 값을 Supabase 프로젝트 값으로 바꿔주세요.
// Supabase 대시보드 > Project Settings > API 에서 확인할 수 있어요.
// - SUPABASE_URL: Project URL
// - SUPABASE_ANON_KEY: anon public key
//
// 주의: service_role 키는 절대 여기에 넣지 마세요.
// service_role 키는 모든 보안 규칙을 우회하므로, GitHub에 올리면 안 됩니다.
// anon public 키는 공개되어도 되도록 설계된 키이고,
// 실제 접근 통제는 supabase-schema.sql의 비밀키 RPC가 담당합니다.
//
// 아래 placeholder 값을 그대로 두면 localStorage 데모 모드로 동작합니다.
// ============================================================
window.FAMILY_CALENDAR_CONFIG = {
  SUPABASE_URL: "https://xhbvweyzblhdxubhtjct.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_8yW6GOuLzcMMedQMZ6LgrA_vQC8V-O4"
};
