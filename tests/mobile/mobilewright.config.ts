import { defineConfig } from 'mobilewright';

// Written by TestExpress for the mobile specs in this folder. Run them from here:
//   npx mobilewright test
export default defineConfig({
  platform: "android",
  timeout: 60_000,
  expect: { timeout: 10_000 },
});
