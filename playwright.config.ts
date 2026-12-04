import {defineConfig} from '@playwright/test'
import {existsSync} from 'node:fs'
export default defineConfig({testDir:'tests',testMatch:'**/*.spec.ts',workers:1,use:{baseURL:'http://127.0.0.1:4197',viewport:{width:1440,height:1000},launchOptions:{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}},webServer:{command:'npm run dev -- --host 127.0.0.1 --port 4197 --strictPort',url:'http://127.0.0.1:4197',reuseExistingServer:false}})
