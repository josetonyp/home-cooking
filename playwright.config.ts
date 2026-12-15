import { defineConfig, devices } from "@playwright/test";

// When the harness drives this test it starts python -m http.server itself
// and passes the resulting URL as E2E_BASE_URL — skip the local webServer so
// we do not double-bind and so the test runs against the harness's instance.
const HARNESS_URL = process.env.E2E_BASE_URL;
const PORT = Number(process.env.E2E_PORT) || 8787;
const BASE_URL = HARNESS_URL || `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  webServer: HARNESS_URL
    ? undefined
    : {
        command: `python3 -m http.server ${PORT} --bind 127.0.0.1`,
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 10_000,
      },
  projects: [
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 7"] },
    },
  ],
});
