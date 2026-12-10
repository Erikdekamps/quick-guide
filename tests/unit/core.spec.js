// The app's core (js/app/core.js): the settings, the font size, and saving when the storage is full.
const { test, expect, load } = require('./load');

const DEFAULTS = { showDone: false, hideDone: false, hideLocked: false, hideMini: false, fontSize: 14, sort: 'name', home: 'quests', theme: 'brown' };
const settings = (saved) => load({ storage: { settings: saved } }).A.S.set;

test.describe('lists', () => {
  test('the sorts, homes, themes, difficulties and lengths', () => {
    const { A } = load();
    expect(A.SORTS.map((x) => x[0])).toEqual(['name', 'opt', 'dif', 'len', 'ser', 'rel']);
    expect(A.SORTS.map((x) => x[1])).toEqual(['A to Z', 'Optimal order', 'Difficulty', 'Length', 'Series', 'Newest']);
    expect(A.HOMES).toEqual([['quests', 'Quests'], ['areas', 'Achievements'], ['todo', 'My list']]);
    expect(A.THEMES).toEqual([['brown', 'Brown'], ['blue', 'Blue']]);
    expect(A.DIF_ORDER).toEqual(['novice', 'intermediate', 'experienced', 'master', 'grandmaster', 'special']);
    expect(A.LEN_ORDER).toEqual(['very short', 'short', 'short to medium', 'medium', 'medium to long', 'long', 'long to very long',
      'very long', 'very, very long']);
    expect(A.TABS.map((x) => x[0])).toEqual(['overview', 'items', 'steps']);
    expect(A.TABS.map((x) => x[1])).toEqual(['Overview', 'Items', 'Steps']);
    expect(A.OV.map((x) => x[0])).toEqual(['details', 'skills', 'enemies', 'rewards']);
    expect(A.OV.map((x) => x[1])).toEqual(['Details', 'Skills', 'Enemies', 'Rewards']);
  });
});

test.describe('settings', () => {
  test('nothing saved gives the defaults', () => {
    expect(load().A.S.set).toEqual(DEFAULTS);
    expect(settings(null)).toEqual(DEFAULTS);
  });

  test('saved switches are kept as true or false', () => {
    expect(settings({ showDone: 1, hideDone: 'yes', hideLocked: true, hideMini: true })).toEqual(
      Object.assign({}, DEFAULTS, { showDone: true, hideDone: true, hideLocked: true, hideMini: true }));
    expect(settings({ showDone: 0, hideDone: '', hideLocked: false, hideMini: false })).toEqual(DEFAULTS);
  });

  test('old settings with kind "quest" hide miniquests, unless hideMini says otherwise', () => {
    expect(settings({ kind: 'quest' }).hideMini).toBe(true);
    expect(settings({ kind: 'all' }).hideMini).toBe(false);
    expect(settings({ kind: 'quest', hideMini: false }).hideMini).toBe(false);
    expect(settings({ kind: 'all', hideMini: true }).hideMini).toBe(true);
  });

  test('every known sort, home and theme is kept; others give the default', () => {
    const { A } = load();
    for (const [s] of A.SORTS) expect(settings({ sort: s }).sort).toBe(s);
    for (const [h] of A.HOMES) expect(settings({ home: h }).home).toBe(h);
    for (const [t] of A.THEMES) expect(settings({ theme: t }).theme).toBe(t);
    expect(settings({ sort: 'A to Z', home: 'Quests', theme: 'red' })).toEqual(DEFAULTS);
    expect(settings({ sort: '', home: null, theme: 3 })).toEqual(DEFAULTS);
  });

  test('the font size', () => {
    expect(settings({ fontSize: 20 }).fontSize).toBe(20);
    expect(settings({ fontSize: 0 }).fontSize).toBe(14);
    expect(settings({ fontSize: 2 }).fontSize).toBe(12);
    expect(settings({ fontSize: 99 }).fontSize).toBe(40);
    expect(settings({ fontSize: '18' }).fontSize).toBe(18);
  });
});

test.describe('font size and lists', () => {
  test('clampFont rounds and keeps it between 12 and 40', () => {
    const { A } = load();
    expect(A.clampFont(16.4)).toBe(16);
    expect(A.clampFont(16.5)).toBe(17);
    expect(A.clampFont(12)).toBe(12);
    expect(A.clampFont(11)).toBe(12);
    expect(A.clampFont(-20)).toBe(12);
    expect(A.clampFont(40)).toBe(40);
    expect(A.clampFont(41)).toBe(40);
    expect(A.clampFont(0)).toBe(14);
    expect(A.clampFont('x')).toBe(14);
    expect(A.clampFont(undefined)).toBe(14);
    expect(A.clampFont('30')).toBe(30);
  });

  test('pick keeps a value only when it is in the list', () => {
    const { A } = load();
    const list = [['a', 'A'], ['b', 'B']];
    expect(A.pick(list, 'a', 'x')).toBe('a');
    expect(A.pick(list, 'b', 'x')).toBe('b');
    expect(A.pick(list, 'A', 'x')).toBe('x');
    expect(A.pick(list, 'c', 'x')).toBe('x');
    expect(A.pick([], 'a', 'x')).toBe('x');
  });
});

test.describe('saving', () => {
  const big = (n) => ({ t: 'x'.repeat(n) });
  const size = (keys) => Object.entries(keys).reduce((n, [k, v]) => n + ('qg1.' + k).length + JSON.stringify(v).length, 0);
  // Storage holding keys, with room for all but one letter more.
  const full = (keys, more) => load({ storage: keys, limit: size(keys) + more - 1 });

  test('a value is saved under qg1., read back and deleted', () => {
    const { A, storage } = load();
    expect(A.sset('note', { a: 1 })).toBe(true);
    expect(storage.saved('note')).toEqual({ a: 1 });
    expect(A.sget('note')).toEqual({ a: 1 });
    A.sdel('note');
    expect(storage.saved('note')).toBe(null);
    expect(A.sget('note')).toBe(null);
  });

  test('when full, the guide read longest ago goes first', () => {
    const { A, storage } = full(
      { meta: { a: { at: 5 }, b: { at: 1 }, c: { at: 9 } }, 'quest.a': big(50), 'quest.b': big(50), 'quest.c': big(50) },
      size({ 'quest.d': big(50) }));
    expect(A.sset('quest.d', big(50))).toBe(true);
    expect(storage.saved('quest.b')).toBe(null);
    expect(storage.saved('quest.a')).not.toBe(null);
    expect(storage.saved('quest.c')).not.toBe(null);
    expect(storage.saved('quest.d')).toEqual(big(50));
  });

  test('a guide without a time goes before one with a time', () => {
    const { A, storage } = full({ meta: { a: { at: 5 } }, 'quest.a': big(50), 'quest.b': big(50) }, size({ x: big(50) }));
    expect(A.sset('x', big(50))).toBe(true);
    expect(storage.saved('quest.b')).toBe(null);
    expect(storage.saved('quest.a')).not.toBe(null);
  });

  test('a guide, area or cape is not dropped to make room for itself', () => {
    for (const k of ['quest.a', 'area.a', 'cape.a']) {
      const old = { fetchedAt: '2026-01-01T00:00:00Z', t: 'x' };
      const { A, storage } = full({ [k]: old }, 10);
      expect(A.sset(k, big(500)), k).toBe(false);
      expect(storage.saved(k), k).toEqual(old);
    }
  });

  test('the guide, area and cape on screen stay', () => {
    const cape = (at) => ({ fetchedAt: at, t: 'x'.repeat(50) });
    const keys = { meta: { a: { at: 1 }, b: { at: 5 } }, 'quest.a': big(50), 'quest.b': big(50) };
    let { A, storage } = full(keys, size({ x: big(50) }));
    A.S.key = 'a';
    expect(A.sset('x', big(50))).toBe(true);
    expect(storage.saved('quest.a')).not.toBe(null);
    expect(storage.saved('quest.b')).toBe(null);
    ({ A, storage } = full({ ameta: { a: { at: 1 }, b: { at: 5 } }, 'area.a': big(50), 'area.b': big(50) }, size({ x: big(50) })));
    A.S.areaKey = 'a';
    expect(A.sset('x', big(50))).toBe(true);
    expect(storage.saved('area.a')).not.toBe(null);
    expect(storage.saved('area.b')).toBe(null);
    ({ A, storage } = full({ 'cape.a': cape('2026-01-01T00:00:00Z'), 'cape.b': cape('2026-02-01T00:00:00Z') }, size({ x: big(50) })));
    A.S.capeKey = 'a';
    expect(A.sset('x', big(50))).toBe(true);
    expect(storage.saved('cape.a')).not.toBe(null);
    expect(storage.saved('cape.b')).toBe(null);
  });

  test('of two read at the same time, the first goes', () => {
    const cape = (at) => ({ fetchedAt: at, t: 'x'.repeat(50) });
    for (const [keys, gone, stays] of /** @type {[object, string, string][]} */ ([
      [{ meta: { a: { at: 3 }, b: { at: 3 } }, 'quest.a': big(50), 'quest.b': big(50) }, 'quest.a', 'quest.b'],
      [{ ameta: { a: { at: 3 }, b: { at: 3 } }, 'area.a': big(50), 'area.b': big(50) }, 'area.a', 'area.b'],
      [{ 'cape.a': cape('2026-01-01T00:00:00Z'), 'cape.b': cape('2026-01-01T00:00:00Z') }, 'cape.a', 'cape.b'],
      [{ 'cape.a': cape('2026-01-01T00:00:00Z'), 'cape.b': cape('2026-03-01T00:00:00Z') }, 'cape.a', 'cape.b']
    ])) {
      const { A, storage } = full(keys, size({ x: big(50) }));
      expect(A.sset('x', big(50)), gone).toBe(true);
      expect(storage.saved(gone), gone).toBe(null);
      expect(storage.saved(stays), gone).not.toBe(null);
    }
  });

  test('what was read for one draw is read again after a value is deleted', () => {
    const { A } = load();
    let n = 0;
    const read = A.forNow(() => ++n);
    expect(read()).toBe(1);
    expect(read()).toBe(1);
    A.sset('x', 1);
    expect(read()).toBe(2);
    A.sdel('x');
    expect(read()).toBe(3);
    A.sset('x', 1);
    A.sdel('x');
    expect(read()).toBe(4);
  });

  test('with no guides left, the area read longest ago goes, then the oldest cape', () => {
    const cape = (at) => ({ fetchedAt: at, t: 'x'.repeat(40) });
    const { A, storage } = full({
      ameta: { a: { at: 7 }, b: { at: 2 } }, 'area.a': big(40), 'area.b': big(40),
      'cape.a': cape('2026-02-01T00:00:00Z'), 'cape.b': cape('2026-01-01T00:00:00Z')
    }, size({ 'note.a': big(40) }));
    expect(A.sset('note.a', big(40))).toBe(true);
    expect(storage.saved('area.b')).toBe(null);
    expect(storage.saved('area.a')).not.toBe(null);
    expect(A.sset('note.b', big(40))).toBe(true);
    expect(storage.saved('area.a')).toBe(null);
    expect(storage.saved('cape.a')).not.toBe(null);
    expect(A.sset('note.c', big(40))).toBe(true);
    expect(storage.saved('cape.b')).toBe(null);
    expect(storage.saved('cape.a')).not.toBe(null);
  });

  test('more than one guide goes when one is not enough', () => {
    const { A, storage } = full(
      { meta: { a: { at: 1 }, b: { at: 2 }, c: { at: 3 } }, 'quest.a': big(50), 'quest.b': big(50), 'quest.c': big(50) },
      20);
    expect(A.sset('x', big(100))).toBe(true);
    expect(storage.saved('quest.a')).toBe(null);
    expect(storage.saved('quest.b')).toBe(null);
    expect(storage.saved('quest.c')).not.toBe(null);
  });

  test('what never fits is kept in memory only, and the rest stays', () => {
    const { A, storage } = full({ settings: { theme: 'blue' } }, 50);
    expect(A.sset('x', big(500))).toBe(false);
    expect(storage.saved('x')).toBe(null);
    expect(A.sget('x')).toEqual(big(500));
    expect(storage.saved('settings')).toEqual({ theme: 'blue' });
    expect(A.sset('x', { t: 1 })).toBe(true);
    expect(storage.saved('x')).toEqual({ t: 1 });
  });
});
