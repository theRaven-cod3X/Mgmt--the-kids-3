// Optional local browser check. Route the journey to local files without contacting any live site.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function visit(page) {
  const links = page.locator('#map .station');
  assert.equal(await links.count(), 12);
  await page.locator('.j-back').focus();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    assert.ok(await links.nth(i).evaluate(link => link.matches(':focus-visible')), 'Tab follows the flight path');
  }
  await page.keyboard.press('Enter');
  await page.locator('#stage-12 details[open]').waitFor();
  assert.equal(new URL(page.url()).hash, '#stage-12');

  for (let i = 0; i < 12; i++) {
    const target = '#stage-' + String(i + 1).padStart(2, '0');
    const station = links.nth(i);
    await station.evaluate(el => el.scrollIntoView({ block: 'center' }));
    const point = await station.evaluate(el => {
      const area = el.querySelector('.station-hit').getBoundingClientRect();
      const mark = el.querySelector('.ring').getBoundingClientRect();
      const name = el.querySelector('.name').getBoundingClientRect();
      const x = area.x + area.width / 2, y = area.y + area.height / 2;
      const beyond = x < mark.x + mark.width / 2 ? -1 : 1;
      const owns = (x, y) => el.contains(document.elementFromPoint(x, y));
      return {
        width: area.width, height: area.height,
        edges: owns(x - 21, y) && owns(x + 21, y),
        centre: owns(mark.x + mark.width / 2, y),
        name: owns(name.x + name.width / 2, name.y + name.height / 2),
        x: x + beyond * 21, y
      };
    });
    assert.ok(point.width >= 44 && point.height >= 44, target + ' has a 44px target');
    assert.ok(point.edges && point.centre && point.name, target + ' owns its left and right edges, animal and label');
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForURL('**/roadmap.html' + target);
    await page.locator(target + ' details[open]').waitFor();
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server'],
  });
  try {
    const page = await browser.newPage({ isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    page.setDefaultTimeout(4000);
    const origin = 'https://malign.io';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || !/^\/[\w.-]+$/.test(url.pathname)) return route.abort();
      const path = join(__dirname, '..', 'crossroads', url.pathname);
      return existsSync(path) ? route.fulfill({ path }) : route.abort();
    });
    for (const [width, height] of [[320, 568], [390, 844], [740, 360], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await page.goto(origin + '/roadmap.html');
      await page.locator('.station .ring').first().waitFor();
      await visit(page);
      console.log(width, height, 'All station links passed keyboard and touch checks');
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
