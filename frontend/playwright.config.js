import process from "node:process";
import { defineConfig } from "@playwright/test";

const e2ePort = process.env.E2E_FRONTEND_PORT || "5174";
const e2eApiPort = process.env.E2E_BACKEND_PORT || "5055";
const frontendUrl = `http://localhost:${e2ePort}`;

export default defineConfig({
    testDir: "./e2e",
    timeout: 60_000,
    retries: 0,
    workers: 1,
    fullyParallel: false,
    use: {
        baseURL: frontendUrl,
        headless: true,
        screenshot: "only-on-failure",
        trace: "retain-on-failure"
    },
    projects: [
        {
            name: "chromium",
            use: { browserName: "chromium" }
        }
    ],
    webServer: [
        {
            command: "npm run test:e2e-server",
            cwd: "../Backend",
            url: `http://127.0.0.1:${e2eApiPort}/health`,
            reuseExistingServer: false,
            timeout: 90_000
        },
        {
            command: `npx vite --port ${e2ePort} --strictPort --bypass-lock`,
            cwd: ".",
            url: frontendUrl,
            reuseExistingServer: false,
            timeout: 90_000,
            env: {
                VITE_API_URL: `http://localhost:${e2eApiPort}/api`
            }
        }
    ]
});
