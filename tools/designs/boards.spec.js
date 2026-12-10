// Builds the design boards and their pictures: npm run designs
//   npm run designs                  every board below
//   npm run designs -- -g "MyList"   only the boards with that in their name
// Each board below is a screen of the app: what is saved before it starts, and the clicks that lead to it. The app
// runs like in the tests (tests/support/app.js: the fake wiki, no internet), so a board always comes out the same.
// The board is the app's own markup with the current style.css (tools/designs/board.js). Its picture is made from
// the board file, at 2x, with the real fonts and the wiki's pictures: that step needs the internet.
const fs = require('fs');
const path = require('path');
const { test } = require('../../tests/support/app');
const B = require('./board');
const { BOARDS, VIS_WAX, YOINK, HATCHET, PENGUINS, COOK, lists, myList } = require('./screens');

const css = fs.readFileSync(path.join(B.ROOT, 'style.css'), 'utf8');

// The pictures show the scrollbar of the list, like the Alt1 browser does (a browser without a window hides it).
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

// Writes the board of what the page shows now, then its picture.
async function save(page, browser, name, title) {
  const shot = await page.evaluate(B.snapshot);
  const text = B.board({ title, html: shot.html, theme: shot.theme === 'blue' ? 'blue' : '', css });
  const changed = B.save(name, text);
  // A board cannot say how far its list is scrolled: the picture gets that from the page.
  const scroll = await page.evaluate(() => { const m = document.getElementById('main'); return m ? m.scrollTop : 0; });
  await picture(browser, name, text, scroll);
  console.log((changed ? 'new   ' : 'same  ') + name);
}
// The picture of a board, from the board file itself. The fonts and the wiki's pictures come from the internet; the
// app's own files (its icon) from this folder, so a picture shows the icon as it is here.
async function picture(browser, name, text, scroll) {
  const p = B.parts(text);
  const context = await browser.newContext({
    viewport: { width: p.width, height: p.height }, deviceScaleFactor: 2, reducedMotion: 'reduce',
    proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined
  });
  const view = await context.newPage(), missed = [];
  await view.route(B.SITE + '**', (route) => route.fulfill({ path: path.join(B.ROOT, new URL(route.request().url()).pathname.replace(/^\/quick-guide\//, '')) }));
  view.on('requestfailed', (r) => missed.push(r.url()));
  await view.setContent(B.page(text), { waitUntil: 'networkidle' });
  await view.evaluate((top) => { const m = document.getElementById('main'); if (m) m.scrollTop = top; return document.fonts.ready; }, scroll || 0);
  if (missed.length) console.log('      ' + name + ': the picture misses ' + missed.length + ' files from the internet (the first: ' + missed[0] + ')');
  await view.screenshot({ path: B.picture(name) });
  await context.close();
}

// ---------- the Components sheet ----------
// The sheet shows the parts of the app next to each other. Its parts are built one by one, as they get a recipe here:
// the markup of the part comes from the app, the words under it are written here. The other parts stay as they are.
const PARTS = {
  // One list with every kind of row: a flat goal, sub tasks two deep with the count that folds them, and a goal
  // that is done with all its sub tasks, folded by itself.
  'My list': {
    caption: 'A list: its name, done / all, and its menu. A goal is one flat row: a tick box, what it says, and its menu. The box at the end of the list ' +
      'takes the next goal: type, Enter, and type another. A goal can have sub tasks under it (Add sub task in its menu), and those their own, four deep: ' +
      'each is done when all under it are, and ticking it ticks them all. The count after it (0 / 2) folds its sub tasks: the small arrow points down ' +
      'when they show, and right when they are folded. A goal that is done with everything under it folds by itself (Penguin points). A sub task has its ' +
      'own menu: edit, add a sub task, move, delete. A goal you wrote yourself can become a list (its sub tasks are the goals), and it gets Open on the ' +
      'wiki when the wiki has a page for it. You can tick any goal; skill levels, quests and tiers also tick themselves. Ticking an area task here ticks ' +
      'it in its area too, and a quest in the quest list. A done goal stays where it is, struck through.',
    pick: ['h2.gh.lh', 'ul.todo'],
    show: async ({ page, wiki }) => {
      await myList(page, wiki, { todo: lists([YOINK, { id: 'g5', kind: 'skill', skill: 'mining', level: 99 }, HATCHET, PENGUINS,
        { id: 'g8', kind: 'other', title: 'Penguin Hide and Seek', wiki: 'Penguin Hide and Seek' }, VIS_WAX, COOK]) });
    }
  }
};

test('Components', async ({ page, wiki, browser }) => {
  let text = B.sheetCss(fs.readFileSync(B.file('Components'), 'utf8'), css);
  for (const [name, part] of Object.entries(PARTS)) {
    await part.show({ page, wiki });
    text = B.sheetPart(text, name, (await page.evaluate(B.snapshot, part.pick)).html, part.caption);
  }
  // How high the sheet is now: the canvas and the picture need to know.
  const context = await browser.newContext({ viewport: { width: B.parts(text).width, height: 800 } });
  const view = await context.newPage();
  await view.route(/^https?:/, (route) => route.abort());
  await view.setContent(B.page(text));
  const height = Math.ceil(await view.locator('.sheet').evaluate((el) => el.getBoundingClientRect().height));
  await context.close();
  text = B.sheetHeight(text, height);
  const layout = JSON.parse(fs.readFileSync(path.join(B.CANVAS, 'canvas.json'), 'utf8'));
  if (layout.boards['Components.dc.html'].h !== height) {
    layout.boards['Components.dc.html'].h = height;
    fs.writeFileSync(path.join(B.CANVAS, 'canvas.json'), JSON.stringify(layout, null, 2) + '\n');
  }
  const changed = B.save('Components', text);
  await picture(browser, 'Components', text);
  console.log((changed ? 'new   ' : 'same  ') + 'Components (' + height + ' px high)');
});

for (const [name, [title, show]] of Object.entries(BOARDS)) {
  test(name, async ({ page, wiki, browser }) => {
    await show({ page, wiki });
    await save(page, browser, name, title);
  });
}
