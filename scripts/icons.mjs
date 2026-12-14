import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
const icon = await readFile('public/icon.svg','utf8');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  for (const [size, path, scale] of [[192,'public/icon-192.png',1],[512,'public/icon-512.png',1],[512,'public/maskable-512.png',.79],[180,'src/app/apple-icon.png',1]]) {
    const page = await browser.newPage({viewport:{width:size,height:size}});
    const transparent = path.startsWith('public/icon');
    await page.setContent('<style>body{margin:0;background:'+(transparent?'transparent':'#2F4BFF')+'}svg{display:block;width:100%;transform:scale('+scale+')}</style>'+icon);
    await page.screenshot({path,omitBackground:transparent});
    await page.close();
  }
} finally { await browser.close(); }
