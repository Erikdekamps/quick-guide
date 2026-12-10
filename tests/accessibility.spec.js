// Accessibility: every screen, checked with axe against WCAG 2.2, levels A and AA (what a screen reader, a keyboard
// and weak eyes need). The screens are the design boards' own (tools/designs/screens.js), and a few more.
// Both themes, because the colours differ. Any problem fails, with what is wrong and where.
const AxeBuilder = require('@axe-core/playwright').default;
const { test, expect, openQuest, openTab, openSettings, withAllAreas, withCapes } = require('./support/app');
const { BOARDS, ardougneHard, start, saved } = require('../tools/designs/screens');

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

// What axe finds on the page as it is now, as lines to read: what is wrong, then where.
// With a menu or a dialog open, only that: it covers the screen behind it, which has its own check without it.
async function problems(page) {
  const axe = new AxeBuilder({ page }).withTags(WCAG);
  for (const id of ['menu', 'tmenu', 'td', 'bk']) if (await page.locator('#' + id).isVisible()) axe.include('#' + id);
  const { violations } = await axe.analyze();
  return violations.map((v) => v.id + ' (' + v.impact + '): ' + v.help + '\n    ' + v.nodes.map((n) => n.target.join(' ')).join('\n    '));
}
async function expectAccessible(page) {
  expect(await problems(page)).toEqual([]);
}

// The screens that have no board.
const MORE = {
  Quests: async ({ page, wiki }, theme) => {
    await start(page, saved(wiki, { settings: { home: 'quests', theme } }));
    await expect(page.locator('#qcount')).toBeVisible();
  },
  Achievements: async ({ page, wiki }, theme) => {
    withAllAreas(wiki); withCapes(wiki);
    await start(page, saved(wiki, { settings: { home: 'areas', theme } }));
    await expect(page.locator('#qcount')).toHaveText('13 areas');
  },
  'A quest: Overview': async ({ page, wiki }, theme) => {
    await start(page, saved(wiki, { settings: { home: 'quests', theme } }));
    await openQuest(page, expect, 'While Guthix Sleeps');
    await openTab(page, 'overview');
  },
  'A quest: Items': async ({ page, wiki }, theme) => {
    await start(page, saved(wiki, { settings: { home: 'quests', theme } }));
    await openQuest(page, expect, 'While Guthix Sleeps');
    await openTab(page, 'items');
  },
  'A quest: Steps': async ({ page, wiki }, theme) => {
    await start(page, saved(wiki, { settings: { home: 'quests', theme } }));
    await openQuest(page, expect, 'While Guthix Sleeps');
    await openTab(page, 'steps');
  },
  'An area': async ({ page, wiki }, theme) => {
    await ardougneHard(page, wiki, theme);
  },
  'An area: its menu': async ({ page, wiki }, theme) => {
    await ardougneHard(page, wiki, theme);
    await page.locator('#menu-btn').click();
    await expect(page.locator('#menu')).toBeVisible();
  },
  'A cape': async ({ page, wiki }, theme) => {
    withAllAreas(wiki); withCapes(wiki);
    await start(page, saved(wiki, { settings: { home: 'areas', theme } }));
    await page.locator('.cape[data-cape="mqc"]').click();
    await expect(page.locator('h1.qt')).toHaveText('Master quest cape');
  },
  Settings: async ({ page, wiki }, theme) => {
    await start(page, saved(wiki, { settings: { theme } }));
    await openSettings(page);
    await expect(page.locator('#settings')).toBeVisible();
  },
  'Export state': async ({ page, wiki }, theme) => {
    await start(page, saved(wiki, { settings: { theme } }));
    await openSettings(page);
    await page.getByRole('button', { name: 'Export state' }).click();
    await expect(page.locator('#bk-text')).not.toHaveValue('');
  }
};

for (const [title, show] of Object.values(BOARDS)) {
  test(title, async ({ page, wiki }) => {
    await show({ page, wiki });
    await expectAccessible(page);
  });
}
for (const [name, show] of Object.entries(MORE)) {
  for (const theme of ['brown', 'blue']) {
    test(name + ', ' + theme, async ({ page, wiki }) => {
      await show({ page, wiki }, theme);
      await expectAccessible(page);
    });
  }
}
