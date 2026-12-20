import {chromium} from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const URL = 'http://localhost:3000';
const CHROME_PATH =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const OUT_DIR =
  '/.aistudio/artifacts/brain/f1ff98ca-21ed-4bc2-94dc-fec8fe780957';

async function main() {
  fs.mkdirSync(OUT_DIR, {recursive: true});
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME_PATH,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  await page.goto(URL, {waitUntil: 'domcontentloaded', timeout: 30000});
  await page.waitForTimeout(1600);

  // Open Sample PDF so Reader toolbar is fully populated
  const sampleBtn = page
    .locator('button')
    .filter({hasText: /Sample PDF|Try Sample/i})
    .first();
  if (await sampleBtn.isVisible().catch(() => false)) {
    await sampleBtn.click();
    await page.waitForTimeout(1500);
  }

  const widths = [1440, 1366, 1280, 1152, 1024, 900, 768];
  let anyIssue = false;

  for (const w of widths) {
    await page.setViewportSize({width: w, height: 900});
    await page.waitForTimeout(350);

    const report = await page.evaluate(() => {
      const tb = document.querySelector('[data-desktop-toolbar="true"]');
      if (!tb) return {error: 'no toolbar'};
      const children = Array.from(tb.children) as HTMLElement[];
      const groupRects = children.map((el, i) => {
        const r = el.getBoundingClientRect();
        return {
          idx: i,
          left: Math.round(r.left),
          right: Math.round(r.right),
          width: Math.round(r.width),
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        };
      });

      const overlaps: string[] = [];
      for (let i = 0; i < groupRects.length; i += 1) {
        for (let j = i + 1; j < groupRects.length; j += 1) {
          if (groupRects[i].right > groupRects[j].left + 1) {
            overlaps.push(`group${i}.right(${groupRects[i].right}) > group${j}.left(${groupRects[j].left})`);
          }
        }
      }

      const clippedGroups = groupRects
        .filter((g) => g.scrollWidth > g.clientWidth + 1)
        .map((g) => `group${g.idx}: scroll=${g.scrollWidth} > client=${g.clientWidth}`);

      // Also check individual visible buttons inside toolbar for physical overlap
      const btns = Array.from(tb.querySelectorAll('button')).filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      const btnOverlaps: string[] = [];
      for (let i = 0; i < btns.length; i += 1) {
        const a = btns[i].getBoundingClientRect();
        for (let j = i + 1; j < btns.length; j += 1) {
          const b = btns[j].getBoundingClientRect();
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 1 && oy > 1) {
            const labelA = btns[i].textContent?.trim() || btns[i].getAttribute('title') || '';
            const labelB = btns[j].textContent?.trim() || btns[j].getAttribute('title') || '';
            btnOverlaps.push(`"${labelA}" <-> "${labelB}" (${Math.round(ox)}px)`);
          }
        }
      }

      return {overlaps, clippedGroups, btnOverlaps, groupRects};
    });

    console.log(`WIDTH ${w}:`, JSON.stringify({
      overlaps: report.overlaps,
      clipped: report.clippedGroups,
      btnOverlaps: report.btnOverlaps,
    }));

    if (
      (report.overlaps && report.overlaps.length > 0) ||
      (report.clippedGroups && report.clippedGroups.length > 0) ||
      (report.btnOverlaps && report.btnOverlaps.length > 0)
    ) {
      anyIssue = true;
    }

    if (w === 1440 || w === 1280 || w === 1024) {
      await page.screenshot({
        path: path.join(OUT_DIR, `toolbar_fixed_${w}.png`),
        clip: {x: 0, y: 0, width: w, height: 140},
      });
    }
  }

  await browser.close();
  if (anyIssue) {
    process.exit(1);
  }
  console.log('ALL_TOOLBAR_WIDTHS_CLEAN');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
