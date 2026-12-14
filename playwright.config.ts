import { defineConfig } from '@playwright/test';
import { authEnv } from './tests/e2e/test-env';

export default defineConfig({
  testDir:'./tests/e2e', workers:1, forbidOnly:true,
  timeout: 60_000, expect:{timeout:8000}, reporter:'list',
  use:{ baseURL:'http://127.0.0.1:3100', locale:'ko-KR', viewport:{width:390,height:844},
    deviceScaleFactor:2, hasTouch:true, isMobile:true, browserName:'chromium',
    launchOptions:{ executablePath: process.env.CHROMIUM_PATH || undefined },
    screenshot:'only-on-failure', trace:'retain-on-failure',
  },
  webServer:{
    command:'npm run seed:test && npm run build && npm run start -- -p 3100 -H 127.0.0.1',
    url:'http://127.0.0.1:3100', timeout:300000, reuseExistingServer:false,
    env:{...authEnv, STORAGE_DRIVER:'local', LOCAL_STORAGE_DIR:'.local-storage-test',
      BLOB_READ_WRITE_TOKEN:'', SITE_URL:'http://127.0.0.1:3100', NEXT_TELEMETRY_DISABLED:'1', VERCEL:'' },
  },
});
