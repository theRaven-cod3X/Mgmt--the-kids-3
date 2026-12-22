// For the browser checks: an adult answers the birth-year question before the leaderboard, the gallery or the coin's pages.
/** @param {import('playwright').Page} page @param {string} [year] */
module.exports = async (page, year = '1990') => {
  const door = page.locator('#age-door');
  if (await door.count()) {
    await door.locator('[data-door="year"]').fill(year);
    await door.locator('[data-door="next"]').press('Enter');
    await door.waitFor({ state: 'hidden' });
    return;
  }
  await page.locator('#year').fill(year);
  await page.locator('#hud .btn.arrow.next').press('Enter');
  await page.locator('#year').waitFor({ state: 'detached' });
};
