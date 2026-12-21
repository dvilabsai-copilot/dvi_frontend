import { defineConfig } from "@playwright/test";
export default defineConfig({testDir:".",testMatch:"smart-booking.browser.spec.ts",timeout:45000,workers:1,use:{browserName:"chromium",baseURL:"http://127.0.0.1:4178",trace:"retain-on-failure"},webServer:{command:"npm run dev -- --host 127.0.0.1 --port 4178 --strictPort",url:"http://127.0.0.1:4178",timeout:120000,reuseExistingServer:false}});
