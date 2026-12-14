// 시험 전용. 흐름 시험의 격리된 로컬 서버에서만 쓴다.
export const authEnv = {
  ADMIN_PASSWORD: 'only-test-login-for-e2e',
  SESSION_PASSWORD: 'test-only-session-password-longer-than-32',
  MANIFEST_SECRET: 'test-only-private-manifest',
};
