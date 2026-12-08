import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const databasePath = path.join(mkdtempSync(path.join(tmpdir(), 'good-look-browser-')), 'test.sqlite');
export default defineConfig({ testDir: './tests/browser', use: { baseURL: 'http://127.0.0.1:4173' }, webServer: { command: 'node server/index.js', port: 4173, env: { PORT: '4173', ADMIN_PASSWORD: 'browser-test-password', DATABASE_PATH: databasePath }, reuseExistingServer: false }, workers: 1 });
