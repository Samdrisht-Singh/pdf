import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';

const ARTIFACT_DIR =
  '/.aistudio/artifacts/brain/f1ff98ca-21ed-4bc2-94dc-fec8fe780957';
const BASE_URL = 'http://localhost:3000';
const CHROMIUM_EXEC =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

const prefix = process.argv[2] || 'mob_after';

async function run() {
  fs.mkdirSync(ARTIFACT_DIR, {recursive: true});
  const browser = await chromium.launch({
    executablePath: fs.existsSync(CHROMIUM_EXEC) ? CHROMIUM_EXEC : undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const context = await browser.newContext({
      viewport: {width: 390, height: 844},
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(25000);

    await page.goto(BASE_URL, {waitUntil: 'networkidle'});
    await page.waitForTimeout(1800);

    const reportMetrics = async (label: string) => {
      const m = await page.evaluate(() => {
        const header = document.querySelector('[data-mobile-header="true"]');
        const headerRect = header?.getBoundingClientRect();
        const headerOverflow = header
          ? header.scrollWidth - header.clientWidth
          : 0;
        const smallHeaderButtons: string[] = [];
        header?.querySelectorAll('button').forEach((btn) => {
          const r = btn.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return;
          if (r.width < 38 || r.height < 38) {
            smallHeaderButtons.push(
              `${(btn.getAttribute('aria-label') || 'btn').slice(0, 16)}(${Math.round(r.width)}x${Math.round(r.height)})`
            );
          }
        });
        return {
          docOverflow:
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
          headerW: Math.round(headerRect?.width ?? 0),
          headerOverflow,
          headerBtnCount: header?.querySelectorAll('button').length ?? 0,
          smallHeaderButtons,
          bottomBarVisible: Boolean(
            document.querySelector('[data-mobile-bottom-bar="true"]')
          ),
        };
      });
      console.log(`[${label}]`, JSON.stringify(m));
      if (m.docOverflow > 1) {
        throw new Error(`Horizontal overflow at ${label}: ${m.docOverflow}px`);
      }
      if (m.headerOverflow > 1) {
        throw new Error(`Header overflow at ${label}: ${m.headerOverflow}px`);
      }
    };

    // 1. Reader landing view on phone (must NOT be covered by Pages sidebar!)
    await reportMetrics('reader-390');
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `${prefix}_reader_390.png`),
    });

    const nav = page.locator('[data-mobile-bottom-bar="true"]');

    // 2. Pages & Reading View sheet
    await nav.locator('button').nth(1).click();
    await page.waitForTimeout(450);
    await reportMetrics('pages-390');
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `${prefix}_pages_390.png`),
    });

    // 3. Annotate & Write sheet
    await page.locator('[data-mobile-sheet="pages"]').getByRole('button', {name: /^Close$/i}).click();
    await page.waitForTimeout(250);
    await nav.locator('button').nth(2).click();
    await page.waitForTimeout(450);
    await reportMetrics('annotate-390');
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `${prefix}_annotate_390.png`),
    });

    // 4. Study & Templates sheet
    await page.locator('[data-mobile-sheet="annotate"]').getByRole('button', {name: /^Close$/i}).click();
    await page.waitForTimeout(250);
    await nav.locator('button').nth(3).click();
    await page.waitForTimeout(450);
    await reportMetrics('study-390');
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `${prefix}_study_390.png`),
    });

    // 5. All Features & Workspaces sheet (Tools)
    await page.locator('[data-mobile-sheet="study"]').getByRole('button', {name: /^Close$/i}).click();
    await page.waitForTimeout(250);
    await nav.locator('button').nth(4).click();
    await page.waitForTimeout(450);
    await reportMetrics('tools-390');
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `${prefix}_tools_390.png`),
    });

    // Verify search filter works inside All Features sheet
    await page.getByLabel('Filter mobile tools').fill('write');
    await page.waitForTimeout(200);
    const writeBtnVisible = await page
      .locator('[data-mobile-sheet="all"]')
      .getByRole('button', {name: /Write Box/i})
      .isVisible();
    console.log(`[search-filter-write] visible=${writeBtnVisible}`);
    if (!writeBtnVisible) {
      throw new Error('Mobile Tools live filter did not match Write Box');
    }

    // 6. Narrower 360x740 Android viewport check
    await page.locator('[data-mobile-sheet="all"]').getByRole('button', {name: /^Close$/i}).click();
    await page.waitForTimeout(250);
    await page.setViewportSize({width: 360, height: 740});
    await page.waitForTimeout(500);
    await reportMetrics('reader-360');
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `${prefix}_360.png`),
    });

    console.log('MOBILE UI AUDIT PASSED ALL CHECKS.');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
