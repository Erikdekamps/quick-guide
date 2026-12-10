// The wiki reader (js/wiki), without a browser: what you type, page addresses, names, the wiki text of an achievement,
// ids, and how it asks the wiki (batches, a few at once, errors). Reading wiki HTML needs a browser: tests/parser.spec.js.
const fs = require('fs');
const path = require('path');
const { test, expect, load, fakeFetch, titlesOf, ROOT } = require('./load');

const W = 'https://runescape.wiki/w/';
const { QG, D } = load();

test.describe('reading what you type', () => {
  const cases = [
    ['', { error: 'empty' }],
    ['   ', { error: 'empty' }],
    ["cook's assistant", { base: "Cook's assistant", title: "Cook's assistant/Quick guide" }],
    ['While_Guthix_Sleeps', { base: 'While Guthix Sleeps', title: 'While Guthix Sleeps/Quick guide' }],
    ['https://runescape.wiki/w/While_Guthix_Sleeps', { base: 'While Guthix Sleeps' }],
    ['https://runescape.wiki/w/While_Guthix_Sleeps/Quick_guide', { base: 'While Guthix Sleeps', title: 'While Guthix Sleeps/Quick guide' }],
    ['https://runescape.wiki/w/Cook%27s_Assistant', { base: "Cook's Assistant" }],
    ['runescape.wiki/w/Dragon_Slayer', { base: 'Dragon Slayer' }],
    ['www.runescape.wiki/w/Dragon_Slayer#Walkthrough', { base: 'Dragon Slayer' }],
    ['https://runescape.wiki/index.php?title=Dragon_Slayer&action=view', { base: 'Dragon Slayer' }],
    ['https://oldschool.runescape.wiki/w/Dragon_Slayer_I', { error: 'osrs' }],
    ['https://example.com/w/Dragon_Slayer', { error: 'not-wiki' }],
    ['https://runescape.wiki/', { error: 'no-page' }],
    ['https://runescape.wiki/w/_', { error: 'no-page' }],
    ['http://', { error: 'bad-link' }]
  ];
  for (const [input, want] of cases) {
    test('"' + input + '"', () => {
      expect(QG.titleFromInput(input)).toMatchObject(/** @type {Record<string, unknown>} */ (want));
    });
  }
});

test('wiki page addresses', () => {
  expect([
    QG.pageUrl("Cook's Assistant"),
    QG.pageUrl('While Guthix Sleeps/Quick guide'),
    QG.pageUrl('Recipe for Disaster: Freeing King Awowogei'),
    QG.pageUrl('Dragon Slayer', 'Part 1')
  ]).toEqual([
    W + "Cook's_Assistant",
    W + 'While_Guthix_Sleeps/Quick_guide',
    W + 'Recipe_for_Disaster:_Freeing_King_Awowogei',
    W + 'Dragon_Slayer#Part%201'
  ]);
});

test('quest names match however they are written (one spelling for all of the app)', () => {
  expect([
    QG.normName('The Restless Ghost'),
    QG.normName('Recipe for Disaster: Freeing King Awowogei'),
    QG.normName('Rocking Out (miniquest)'),
    QG.normName('Ernest & the Chicken'),
    QG.normName('Pokémon')
  ]).toEqual(['therestlessghost', 'recipefordisasterfreeingkingawowogei', 'rockingout', 'ernestandthechicken', 'pokemon']);
  expect(QG.normName('Rune Mysteries')).toBe(QG.normName('rune mysteries!'));
  expect(D.norm).toBeUndefined();
});

// Your ticks are saved by these ids. If one of these changes, ticks people have saved no longer match: change the
// numbers here only on purpose (and raise the matching *_VERSION).
test('ids stay the same', () => {
  expect([QG.hash('Talk to the Cook in Lumbridge Castle.'), QG.hash('step'), QG.hash('lumbridge easyYoink!'), QG.hash('')])
    .toEqual(['n6aes1', '1jaeuxb', 'ib43f9', 'ztntfp']);
  expect(['Part 1: Getting started', 'Ernest & the Chicken!', 'Café crème', '???', '  Walkthrough  '].map(QG.slug))
    .toEqual(['part-1-getting-started', 'ernest-the-chicken', 'cafe-creme', 'part', 'walkthrough']);
});

test.describe('cleaning wiki text', () => {
  test('comments come out completely, also one that makes another when taken out; one not closed hides the rest', () => {
    expect(QG.noComments('a<!-- x -->b')).toBe('ab');
    expect(QG.noComments('a<!<!-- x -->-- y -->b')).toBe('ab');
    expect(QG.noComments('a <!-- not closed\nb')).toBe('a ');
    for (const s of ['<!--<!-- -->-->x', '<!<!--- -->-- -->', '<!-<!-- -->- x -->']) expect(QG.noComments(s)).not.toContain('<!--');
  });

  test('line breaks at the ends go, however many', () => {
    expect(QG.trimBreaks('<br> <br>Text<br><br> ')).toBe('Text');
    expect(QG.trimBreaks('a<br>b')).toBe('a<br>b');
    expect(QG.trimBreaks('<br>')).toBe('');
  });
});

test.describe("an achievement's wiki text", () => {
  const pages = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'wiki', 'cape-achievements.json'), 'utf8'));
  const lead = (t) => pages[t].lead;
  const box = (req) => '{{Infobox Achievement\n|requirements =\n' + req + '\n}}';

  test('what an achievement needs: wikitext that is written another way', () => {
    const box = (req) => '{{Infobox Achievement\n|name = X\n|requirements = ' + req + '\n|id = 1\n}}';
    // no text at all
    expect(QG.cheevoNeeds()).toEqual({ skills: [], links: [], oneOf: [], other: [] });
    // a "|" inside a comment is not the end of the requirements
    expect(QG.cheevoNeeds(box('<!-- a | b -->\n* [[Swept Away]]')).links).toEqual([{ name: 'Swept Away', partial: false }]);
    // a level written another way is kept as words; one written the usual way is still a level
    expect(QG.cheevoNeeds(box('\n* {{Skillreq|Magic|level=93}}\n* {{Skillreq|Combat}}\n* {{Skillreq|Mining|50}}')))
      .toEqual({ skills: [{ skill: 'Mining', level: 50, boost: false }], links: [], oneOf: [], other: ['93 Magic', 'Combat'] });
    // a template in a template, a footnote, a line break and a picture leave no pieces behind
    expect(QG.cheevoNeeds(box('\n* Own a {{plink|Rune bar|txt={{fact}} bar}} first\n* Kill 5 dragons<ref>See [[x]]</ref><br />twice<ref name="a" />\n* [[File:Coins 1.png|20px|link=Coins]] 5 coins')).other)
      .toEqual(['Own a first', 'Kill 5 dragons twice', '5 coins']);
  });

  test('what it needs, and the capes it counts for (real pages)', () => {
    // levels (boostable or not), quests ("partial" when part of it is enough), and which capes
    expect(QG.cheevoNeeds(lead('Advanced Sweeping'))).toEqual({ skills: [{ skill: 'Magic', level: 93, boost: true }], oneOf: [], other: [],
      links: [{ name: 'Swept Away', partial: false }, { name: 'Diamond in the Rough', partial: false }, { name: 'Lunar Diplomacy', partial: true }, { name: 'Underground Pass', partial: true }] });
    expect(QG.cheevoCapes(lead('Advanced Sweeping'))).toEqual(['mqc']);
    // one of several levels: the app can tell if you have one
    expect(QG.cheevoNeeds(lead("Conquered Everyone's Heart"))).toEqual({ skills: [{ skill: 'Constitution', level: 70, boost: false }], links: [], other: [],
      oneOf: [{ text: '60 Strength or 60 Agility', any: [[{ skill: 'Strength', level: 60 }], [{ skill: 'Agility', level: 60 }]] }] });
    expect(QG.cheevoCapes(lead('Bane Tuner'))).toEqual(['mqc', 'comp']);
    expect(QG.cheevoNeeds(lead('A bug in the system'))).toEqual({ skills: [], links: [], oneOf: [], other: [] });
  });

  test('other forms the wiki uses: a template over more lines, groups of levels, plain words', () => {
    expect(QG.cheevoNeeds('{{Infobox Achievement\n|requirements =\n{{Achievement requirement\n|or = y\n|{{Achievement requirement|Agility|90}}\n|{{Achievement requirement|Cooking|90}}\n}}\n|id = 409\n}}').oneOf)
      .toEqual([{ text: '90 Agility or 90 Cooking', any: [[{ skill: 'Agility', level: 90 }], [{ skill: 'Cooking', level: 90 }]] }]);
    expect(QG.cheevoNeeds('{{Infobox Achievement\n|requirements = \n{{Achievement requirement\n|or = y\n|\n* {{Skillreq|Fishing|90}}\n* {{Skillreq|Slayer|90}}\n|\n* {{Skillreq|Prayer|90}}\n}}\n}}').oneOf)
      .toEqual([{ text: '90 Fishing + 90 Slayer or 90 Prayer', any: [[{ skill: 'Fishing', level: 90 }, { skill: 'Slayer', level: 90 }], [{ skill: 'Prayer', level: 90 }]] }]);
    expect(QG.cheevoNeeds(box('* Tier 10 [[Fort Forinthry|the fort]] in the [[Wilderness]].\n* None') + '\n|mqc = yes'))
      .toEqual({ skills: [], links: [], oneOf: [], other: ['Tier 10 the fort in the Wilderness'] });
    // levels in words count too; with something that is not a level, it stays words
    const words = QG.cheevoNeeds(box('* {{Achievement requirement|or = y|80 Attack|80 [[Strength]]}}\n* {{Achievement requirement|or = y|81 Woodcutting|find an idol}}'));
    expect(words.oneOf).toEqual([{ text: '80 Attack or 80 Strength', any: [[{ skill: 'Attack', level: 80 }], [{ skill: 'Strength', level: 80 }]] }]);
    expect(words.other).toEqual(['81 Woodcutting or find an idol']);
  });

  test('comments are left out, also one that makes another, and one not closed hides the rest, like on the wiki', () => {
    const noted = QG.cheevoNeeds(box('* {{Skillreq|Magic|50}} <!-- a note -->\n* [[Swept Away]]<!<!-- x -->--\n* [[Diamond in the Rough]]'));
    expect(noted).toEqual({ skills: [{ skill: 'Magic', level: 50, boost: false }], links: [{ name: 'Swept Away', partial: false }], oneOf: [], other: [] });
    expect(JSON.stringify(noted)).not.toContain('<!--');
    expect(QG.cheevoNeeds(box('* [[Swept Away]]\n* [[Ode of the Devourer]] <!-- not closed\n* [[Diamond in the Rough]]')).links.map((l) => l.name))
      .toEqual(['Swept Away', 'Ode of the Devourer']);
  });

  test('no requirements, a list page, "see", and one capes line each', () => {
    expect(QG.cheevoNeeds('{{Infobox Achievement\n|name = X\n}}')).toEqual({ skills: [], links: [], oneOf: [], other: [] });
    expect(QG.cheevoNeeds(box('* {{List of quests}}\n* See [[Somewhere]]\n* None.'))).toEqual({ skills: [], links: [], oneOf: [], other: [] });
    expect(QG.cheevoCapes('{{Infobox Achievement\n|mqc = yes\n|comp = Yes\n|trimmed = yes\n|mqc = yes\n}}')).toEqual(['mqc', 'comp', 'trim']);
    expect(QG.cheevoCapes('{{Infobox Achievement\n|mqc = no\n}}')).toEqual([]);
  });
});

test.describe('asking the wiki', () => {
  test('an answer in parts (the wiki says "continue"): the rest is asked for, and the parts are one answer', async () => {
    const fetch = fakeFetch((url) => (/rvcontinue=/.test(url) ?
      { json: { batchcomplete: true, query: { pages: [{ title: 'A', touched: '2026-11-01T00:00:00Z', revisions: [{ revid: 5, timestamp: '2026-10-01T00:00:00Z' }] }, { title: 'B', lastrevid: 7 }] } } } :
      { json: { continue: { rvcontinue: '12|x', continue: '||' }, query: { normalized: [{ from: 'a', to: 'A' }], pages: [{ title: 'A', lastrevid: 5 }] } } }));
    const out = await load({ fetch }).QG.pageInfo(['a', 'B']);
    expect(fetch.urls).toHaveLength(2);
    expect(fetch.urls[1]).toContain('&rvcontinue=12%7Cx&continue=%7C%7C');
    expect(out).toEqual({ a: { rev: 5, edited: '2026-10-01T00:00:00Z', touched: '2026-11-01T00:00:00Z' }, B: { rev: 7, edited: '', touched: '' } });
  });

  test('parts without a query, or with only some lists, are joined too', async () => {
    let n = 0;
    const fetch = fakeFetch(() => [
      { json: { continue: { c: '1' } } },
      { json: { continue: { c: '2' }, query: { redirects: [{ from: 'Old', to: 'New' }], pages: [{ title: 'New' }] } } },
      { json: { batchcomplete: true } }
    ][n++]);
    expect(await load({ fetch }).QG.findPages(['Old'])).toEqual({ Old: 'New' });
    expect(fetch.urls).toHaveLength(3);
  });

  test('an answer that never stops saying "continue" is asked for 20 times at most', async () => {
    const fetch = fakeFetch(() => ({ json: { continue: { c: '1' }, query: { pages: [{ title: 'A', missing: true }] } } }));
    expect(await load({ fetch }).QG.findPages(['A'])).toEqual({});
    expect(fetch.urls).toHaveLength(20);
  });

  test('only a question (action=query) is asked again for the rest', async () => {
    const fetch = fakeFetch(() => ({ json: { continue: { c: '1' }, parse: { title: 'X', text: '<p>x</p>' } } }));
    const p = await load({ fetch }).window.QuickGuideWiki.fetchPage('X');
    expect(p).toMatchObject({ title: 'X', html: '<p>x</p>', revid: 0 });
    expect(fetch.urls).toHaveLength(1);
  });

  test('an answer that is no JSON is said plainly', async () => {
    await expect(load({ fetch: fakeFetch(() => ({ json: null })) }).QG.findPages(['X'])).rejects.toMatchObject({ code: 'format', message: 'The wiki sent something unexpected.' });
    await expect(load({ fetch: fakeFetch(() => ({ json: { batchcomplete: true } })) }).window.QuickGuideWiki.fetchPage('X')).rejects.toMatchObject({ code: 'format' });
  });

  test('the quest lists and the order: a page the wiki does not send says which', async () => {
    const app = load({ fetch: fakeFetch(() => ({ json: { batchcomplete: true } })) });
    await expect(app.D.loadList()).rejects.toMatchObject({ code: 'format', message: 'The wiki did not send the quest list.' });
    await expect(app.D.loadMinis()).rejects.toMatchObject({ code: 'format', message: 'The wiki did not send the miniquest list.' });
    await expect(app.D.loadOrder()).rejects.toMatchObject({ code: 'format', message: 'The wiki did not send the quest order.' });
  });

  test('a few at a time: every item gets its turn, at most that many at once', async () => {
    let open = 0, most = 0;
    const done = [];
    await QG.inTurns([1, 2, 3, 4, 5, 6, 7], (x) => {
      open++;
      most = Math.max(most, open);
      return new Promise((/** @type {(v?: any) => void} */ r) => { setTimeout(() => { open--; done.push(x); r(); }, 1); });
    }, 3);
    expect(most).toBe(3);
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(await QG.inTurns([], () => { throw new Error('never'); }, 3)).toEqual([]);
  });

  test('when pages changed: 50 a request, 2 requests at once', async () => {
    const fetch = fakeFetch((url) => ({ json: { query: { pages: titlesOf(url).map((t, i) => ({ title: t, lastrevid: 1000 + i, touched: '2026-11-20T10:00:00Z',
      revisions: [{ revid: 1000 + i, timestamp: '2026-11-19T10:00:00Z' }] })) } } }));
    const info = await load({ fetch }).QG.pageInfo(Array.from({ length: 120 }, (_, i) => 'Page ' + i));
    expect(fetch.urls.map((u) => titlesOf(u).length)).toEqual([50, 50, 20]);
    expect(fetch.most).toBe(2);
    expect(fetch.urls[0]).toContain('prop=info%7Crevisions&rvprop=ids%7Ctimestamp');
    expect(Object.keys(info)).toHaveLength(120);
    expect(info['Page 0']).toEqual({ rev: 1000, edited: '2026-11-19T10:00:00Z', touched: '2026-11-20T10:00:00Z' });
  });

  test('when pages changed: a name the wiki writes differently, a redirect, a page it does not have', async () => {
    const fetch = fakeFetch(() => ({ json: { query: {
      normalized: [{ from: "cook's assistant", to: "Cook's assistant" }],
      redirects: [{ from: "Cook's assistant", to: "Cook's Assistant" }],
      pages: [{ title: "Cook's Assistant", lastrevid: 7, touched: 'T', revisions: [{ revid: 7, timestamp: 'E' }] }, { title: 'Gone', missing: true }]
    } } }));
    expect(await load({ fetch }).QG.pageInfo(["cook's assistant", 'Gone', 'Not in the answer']))
      .toEqual({ "cook's assistant": { rev: 7, edited: 'E', touched: 'T' }, Gone: { missing: true } });
  });

  test('when pages changed: a request that fails leaves its pages out (unknown, so read again); the others still come', async () => {
    const fetch = fakeFetch((url) => {
      const first = titlesOf(url)[0];
      if (first === 'Page 0') return { status: 500, json: {} };
      if (first === 'Page 50') throw new TypeError('Failed to fetch');
      return { json: { query: { pages: titlesOf(url).map((t) => ({ title: t, lastrevid: 1 })) } } };
    });
    const info = await load({ fetch }).QG.pageInfo(Array.from({ length: 120 }, (_, i) => 'Page ' + i));
    expect(Object.keys(info)).toEqual(Array.from({ length: 20 }, (_, i) => 'Page ' + (100 + i)));
  });

  test('which names the wiki has: after its capitals and a redirect; missing and bad names are left out', async () => {
    const fetch = fakeFetch(() => ({ json: { query: {
      normalized: [{ from: 'dragon slayer', to: 'Dragon slayer' }],
      redirects: [{ from: 'Dragon slayer', to: 'Dragon Slayer' }],
      pages: [{ title: 'Dragon Slayer' }, { title: 'Nope', missing: true }, { title: 'Bad<', invalid: true }]
    } } }));
    expect(await load({ fetch }).QG.findPages(['dragon slayer', 'Nope', 'Bad<'])).toEqual({ 'dragon slayer': 'Dragon Slayer' });
    expect(titlesOf(fetch.urls[0])).toEqual(['dragon slayer', 'Nope', 'Bad<']);
  });

  test('which names the wiki has: what goes wrong is said plainly', async () => {
    await expect(load({ fetch: fakeFetch(() => ({ status: 503, json: {} })) }).QG.findPages(['X'])).rejects.toThrow('The wiki answered with error 503.');
    // an error inside a normal answer is said too, in the wiki's words
    await expect(load({ fetch: fakeFetch(() => ({ json: { error: 'x' } })) }).QG.findPages(['X'])).rejects.toThrow('The wiki could not answer.');
    await expect(load({ fetch: fakeFetch(() => ({ json: { error: { code: 'badtitle', info: 'Bad title "<".' } } })) }).QG.findPages(['<'])).rejects.toMatchObject({ code: 'badtitle', message: 'Bad title "<".' });
    await expect(load({ fetch: fakeFetch(() => ({ json: { batchcomplete: true } })) }).QG.findPages(['X'])).rejects.toThrow('The wiki sent something unexpected.');
  });

  // The app with a clock that does not wait; waits: how long it would have waited each time (not the 25 seconds a read gets).
  const quick = (fetch) => {
    const app = load({ fetch });
    app.waits = [];
    app.window.setTimeout = (f, ms) => { if (ms !== 25000) app.waits.push(ms); return setTimeout(f, ms === 25000 ? ms : 0); };
    app.window.clearTimeout = clearTimeout;
    return app;
  };
  const ok = (url) => ({ json: { query: { pages: titlesOf(url).map((t) => ({ title: t, lastrevid: 1 })) } } });
  // The first answer is what the test says, the next ones are fine.
  const firstThen = (first) => { let n = 0; return fakeFetch((url) => (n++ ? ok(url) : first(url))); };

  test('a busy wiki is asked once more, after a second: error 429, error 503, "maxlag" and "ratelimited"', async () => {
    for (const first of [{ status: 429, json: {} }, { status: 503, json: {} }, { json: { error: { code: 'maxlag' } } }, { json: { error: { code: 'ratelimited' } } }]) {
      const fetch = firstThen(() => first), app = quick(fetch);
      expect(Object.keys(await app.QG.pageInfo(['A', 'B']))).toEqual(['A', 'B']);
      expect(fetch.urls).toHaveLength(2);
      expect(app.waits).toEqual([1000]);
    }
  });

  test('it waits as long as the wiki asks, at most 5 seconds', async () => {
    for (const [asks, waits] of [['2', 2000], ['60', 5000], ['soon', 1000]]) {
      let n = 0;
      const fetch = (url) => Promise.resolve(n++ ? { ok: true, status: 200, json: () => Promise.resolve(ok(url).json) } :
        { ok: false, status: 429, headers: { get: (h) => (h === 'Retry-After' ? asks : null) }, json: () => Promise.resolve({}) });
      const app = quick(fetch);
      expect(Object.keys(await app.QG.pageInfo(['A']))).toEqual(['A']);
      expect(app.waits).toEqual([waits]);
    }
  });

  test('a connection that drops is tried once more; a second failure is the end', async () => {
    const fetch = firstThen(() => { throw new TypeError('Failed to fetch'); }), app = quick(fetch);
    expect(await app.QG.findPages(['A'])).toEqual({ A: 'A' });
    expect(fetch.urls).toHaveLength(2);
    const never = fakeFetch(() => { throw new TypeError('Failed to fetch'); });
    await expect(quick(never).QG.findPages(['A'])).rejects.toThrow('Failed to fetch');
    expect(never.urls).toHaveLength(2);
  });

  test('not asked again: an answer that takes too long, and a mistake in the question', async () => {
    let asked = 0;
    const slow = (url, opts) => { asked++; return new Promise((done, fail) => { opts.signal.addEventListener('abort', () => fail(Object.assign(new Error('Cut off'), { name: 'AbortError' }))); }); };
    const app = load({ fetch: slow });
    app.window.setTimeout = (f) => setTimeout(f, 5);
    expect(await app.QG.pageInfo(['A'])).toEqual({});
    expect(asked).toBe(1);
    const wrong = fakeFetch(() => ({ json: { error: { code: 'toomanyvalues' } } })), app2 = quick(wrong);
    expect(await app2.QG.pageInfo(['A'])).toEqual({});
    expect(wrong.urls).toHaveLength(1);
    expect(app2.waits).toEqual([]);
  });

  // An answer that starts and never ends: its first part is there, the rest only stops when the read is cut off.
  const stalled = (url, opts) => Promise.resolve({ ok: true, status: 200, json: () => new Promise((done, fail) => {
    opts.signal.addEventListener('abort', () => fail(Object.assign(new Error('Cut off'), { name: 'AbortError' })));
  }) });
  // The app, with a clock where the wiki's time is up at once.
  const hasty = () => { const app = load({ fetch: stalled }); app.window.setTimeout = (f) => setTimeout(f, 5); return app; };

  test('which names the wiki has: an answer that never ends is cut off', async () => {
    // (it ends with an error, so the lookups after it go on)
    await expect(hasty().QG.findPages(['X'])).rejects.toMatchObject({ code: 'timeout', message: 'The wiki took too long to answer.' });
  });

  test('the quest list: an answer that starts and never ends is cut off too', async () => {
    await expect(hasty().D.loadList()).rejects.toMatchObject({ code: 'timeout' });
  });
});

test.describe('patterns for wiki pages', () => {
  const Wk = load().window.QuickGuideWiki;

  test('a skill and its level, for every skill', () => {
    expect(Wk.SKILLS).toHaveLength(29);
    for (const s of Wk.SKILLS) {
      expect(Wk.SKILL_RE.exec('70 ' + s + ' (boostable)'), s).toEqual(expect.arrayContaining(['70', s, '(boostable)']));
      expect(Wk.SKILL_RE.test('5' + s.toLowerCase()), s).toBe(true);
    }
    expect(Wk.SKILL_RE.test('1000 Magic')).toBe(false);
    expect(Wk.SKILL_RE.test('Magic 70')).toBe(false);
    expect(Wk.SKILL_RE.test('70 Magical')).toBe(false);
  });

  test('a fairy ring code', () => {
    for (const c of ['AIP', 'DLS', 'BJQ', 'CKR']) expect(Wk.FAIRY_RE.test(c), c).toBe(true);
    for (const c of ['EIP', 'AHP', 'AIT', 'aip', 'AIPS', 'XAIP', 'AI']) expect(Wk.FAIRY_RE.test(c), c).toBe(false);
  });

  test('blocks, tags to drop and inline tags', () => {
    for (const t of ['P', 'DIV', 'H1', 'H6', 'TABLE', 'TD', 'CAPTION']) expect(Wk.BLOCK_RE.test(t), t).toBe(true);
    for (const t of ['H7', 'PRE', 'XP', 'PX', 'SPAN', 'TDX']) expect(Wk.BLOCK_RE.test(t), t).toBe(false);
    for (const t of ['STYLE', 'SCRIPT', 'svg', 'math', 'IFRAME']) expect(Wk.DROP_RE.test(t), t).toBe(true);
    for (const t of ['SCRIPTS', 'XSTYLE', 'DIV']) expect(Wk.DROP_RE.test(t), t).toBe(false);
    for (const t of ['A', 'B', 'SPAN', 'IMG', 'BR']) expect(Wk.INLINE_RE.test(t), t).toBe(true);
    for (const t of ['AB', 'XA', 'DIV', 'P']) expect(Wk.INLINE_RE.test(t), t).toBe(false);
  });
});

test.describe("a player's levels", () => {
  const HISCORE = ['Overall', 'Attack', 'Defence', 'Strength', 'Constitution', 'Ranged', 'Prayer', 'Magic', 'Cooking',
    'Woodcutting', 'Fletching', 'Fishing', 'Firemaking', 'Crafting', 'Smithing', 'Mining', 'Herblore', 'Agility', 'Thieving',
    'Slayer', 'Farming', 'Runecrafting', 'Hunter', 'Construction', 'Summoning', 'Dungeoneering', 'Divination', 'Invention',
    'Archaeology', 'Necromancy'];
  const quests = [{ title: 'Rune Mysteries', status: 'COMPLETED' }];

  test('the hiscores give every skill by its number', async () => {
    const fetch = fakeFetch((url) => {
      if (/playerData/.test(url)) return { status: 404, json: {} };
      if (/playerQuests/.test(url)) return { json: { quests } };
      return { json: { skills: HISCORE.map((s, id) => ({ id, level: id + 1 })) } };
    });
    const p = await load({ fetch }).QG.loadPlayer('Bob');
    expect(p.source).toBe('RuneMetrics');
    expect(p.levels).toEqual(Object.fromEntries(HISCORE.map((s, id) => [s.toLowerCase(), id + 1])));
  });

  test('the Player Data API: through the wiki, else at Jagex, with the game\'s own skill names', async () => {
    const fetch = fakeFetch((url) => {
      if (url.startsWith('https://runescape.wiki/')) throw new Error('down');
      return { json: { name: 'Bob', quests, skills: { hitpoints: { level: 90 }, runecraft: { level: 80 }, magic: { level: 99 } } } };
    });
    const p = await load({ fetch }).QG.loadPlayer('Bob');
    expect(fetch.urls.map((u) => u.split('/api/')[0])).toEqual([
      'https://runescape.wiki/cors/m=adventurers-log', 'https://secure.runescape.com/m=adventurers-log']);
    expect(p).toMatchObject({ source: 'Player Data', levels: { constitution: 90, runecrafting: 80, magic: 99 } });
  });
});

test.describe("a player's quests", () => {
  const without = (p) => { const o = Object.assign({}, p); delete o.at; return o; };
  const game = [
    { title: 'Rune Mysteries', status: 'COMPLETED' },
    { title: 'Dragon Slayer', status: 'STARTED', eligible: false },
    { title: 'Imp Catcher', status: 'NOT_STARTED', eligible: false },
    { title: 'Cook\'s Assistant', status: 'NOT_STARTED', eligible: true },
    { title: 'Druidic Ritual', status: 'NOT_STARTED' },
    { status: 'COMPLETED' }, null
  ];
  const quests = { runemysteries: 2, dragonslayer: 1, impcatcher: 0, cooksassistant: 0, druidicritual: 0 };
  const titles = { runemysteries: 'Rune Mysteries', dragonslayer: 'Dragon Slayer', impcatcher: 'Imp Catcher',
    cooksassistant: 'Cook\'s Assistant', druidicritual: 'Druidic Ritual' };

  test('the Player Data API: quests, locked quests, levels and quest points', async () => {
    const fetch = fakeFetch(() => ({ json: { name: ' Bob  ', qp: 120, qp_max: 400, quests: game,
      skills: { magic: { level: 99 }, attack: { level: 'x' }, prayer: { level: '70' } } } }));
    const p = await load({ fetch }).QG.loadPlayer(' bob ');
    expect(fetch.urls).toEqual(['https://runescape.wiki/cors/m=adventurers-log/api/v1/playerData/bob?includeQuests=true&includeSkills=true']);
    expect(Date.parse(p.at)).toBeGreaterThan(0);
    expect(without(p)).toEqual({ name: 'Bob', source: 'Player Data', quests, titles, levels: { magic: 99, prayer: 70 },
      locked: { impcatcher: 1 }, done: 1, started: 1, qp: 120, qpMax: 400 });
  });

  test('the Player Data API: quests as a map, no name, no quest points, no skills', async () => {
    const fetch = fakeFetch(() => ({ json: { qp: null, qp_max: 'x', skills: 'none',
      quests: { 1: { title: 'Rune Mysteries', status: 'COMPLETED' }, 2: { title: 'Imp Catcher', status: 'COMPLETED' } } } }));
    expect(without(await load({ fetch }).QG.loadPlayer('Ann B'))).toEqual({ name: 'Ann B', source: 'Player Data',
      quests: { runemysteries: 2, impcatcher: 2 }, titles: { runemysteries: 'Rune Mysteries', impcatcher: 'Imp Catcher' },
      levels: {}, locked: {}, done: 2, started: 0 });
    expect(fetch.urls[0]).toContain('/playerData/Ann%20B?');
  });

  test('a player the game does not know is "nodata" at once', async () => {
    const fetch = fakeFetch(() => ({ status: 404, json: { error: 'PLAYER_NOT_FOUND' } }));
    await expect(load({ fetch }).QG.loadPlayer('Nobody')).rejects.toMatchObject({ code: 'nodata' });
    expect(fetch.urls).toHaveLength(1);
  });

  test('an answer that is not ok is not used, even with quests in it', async () => {
    const fetch = fakeFetch((url) => (url.startsWith('https://runescape.wiki/cors/m=adventurers-log/api/v1/playerData/') ?
      { status: 500, json: { quests: game } } : { json: { name: 'Bob', quests: [game[0]] } }));
    const p = await load({ fetch }).QG.loadPlayer('Bob');
    expect(fetch.urls).toHaveLength(2);
    expect(p.quests).toEqual({ runemysteries: 2 });
  });

  test('RuneMetrics, when the Player Data API has no quests', async () => {
    const fetch = fakeFetch((url) => {
      if (/playerData/.test(url)) return { json: { quests: [] } };
      if (/playerQuests/.test(url)) return { json: { quests: game } };
      return { json: { skills: [{ id: 7, level: 80 }, { id: 99, level: 5 }, { id: 3, level: 'x' }, null] } };
    });
    const p = await load({ fetch }).QG.loadPlayer('Bob');
    expect(fetch.urls.slice(2)).toEqual(['https://runescape.wiki/cors/m=adventurers-log/api/v1/playerQuests/Bob',
      'https://runescape.wiki/cors/m=hiscore/index_lite.json?player=Bob']);
    expect(without(p)).toEqual({ name: 'Bob', source: 'RuneMetrics', quests, titles, levels: { magic: 80 },
      locked: { impcatcher: 1 }, done: 1, started: 1 });
  });

  test('RuneMetrics: levels without quests still count; nothing at all is an error', async () => {
    const levels = fakeFetch((url) => (/hiscore/.test(url) ? { json: { skills: [{ id: 1, level: 50 }] } } : { status: 404, json: {} }));
    expect(await load({ fetch: levels }).QG.loadPlayer('Bob')).toMatchObject({ source: 'RuneMetrics', quests: {}, levels: { attack: 50 }, done: 0 });
    const empty = fakeFetch((url) => (/hiscore/.test(url) ? { json: { skills: 'none' } } : { json: { quests: [] } }));
    await expect(load({ fetch: empty }).QG.loadPlayer('Bob')).rejects.toMatchObject({ code: 'nodata' });
    const down = fakeFetch(() => { throw new Error('down'); });
    await expect(load({ fetch: down }).QG.loadPlayer('Bob')).rejects.toMatchObject({ code: 'network' });
    const half = fakeFetch((url) => { if (/hiscore/.test(url)) throw new Error('down'); return { json: {} }; });
    await expect(load({ fetch: half }).QG.loadPlayer('Bob')).rejects.toMatchObject({ code: 'nodata' });
  });
});

test.describe("a player's lookup going wrong", () => {
  test('RuneMetrics: quests without levels still count', async () => {
    const fetch = fakeFetch((url) => (/playerQuests/.test(url) ? { json: { quests: [{ title: 'Rune Mysteries', status: 'COMPLETED' }] } } : { status: 404, json: {} }));
    expect(await load({ fetch }).QG.loadPlayer('Ann')).toMatchObject({ source: 'RuneMetrics', quests: { runemysteries: 2 }, levels: {}, done: 1 });
  });

  test('what each error says', async () => {
    const unknown = fakeFetch(() => ({ status: 404, json: { error: 'PLAYER_NOT_FOUND' } }));
    await expect(load({ fetch: unknown }).QG.loadPlayer('Nobody')).rejects.toMatchObject({ code: 'nodata', message: 'No such player.' });
    const empty = fakeFetch(() => ({ json: {} }));
    await expect(load({ fetch: empty }).QG.loadPlayer('Bob')).rejects.toMatchObject({ code: 'nodata', message: 'No player data.' });
  });

  test('both too slow is "timeout"', async () => {
    const slow = fakeFetch(() => { throw Object.assign(new Error('slow'), { name: 'AbortError' }); });
    await expect(load({ fetch: slow }).QG.loadPlayer('Bob')).rejects.toMatchObject({ code: 'timeout' });
  });
});
