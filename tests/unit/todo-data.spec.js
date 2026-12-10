// My list's data (js/app/todo-data.js): skills, what is kept of a saved or imported goal, what you type, and a pasted list.
const { test, expect, load } = require('./load');

const { A } = load();
const T = A.T;
const SKILLS = ['Attack', 'Defence', 'Strength', 'Constitution', 'Ranged', 'Prayer', 'Magic', 'Cooking', 'Woodcutting', 'Fletching',
  'Fishing', 'Firemaking', 'Crafting', 'Smithing', 'Mining', 'Herblore', 'Agility', 'Thieving', 'Slayer', 'Farming', 'Runecrafting',
  'Hunter', 'Construction', 'Summoning', 'Dungeoneering', 'Divination', 'Invention', 'Archaeology', 'Necromancy'];
const SHORT = { att: 'attack', def: 'defence', defense: 'defence', str: 'strength', hp: 'constitution', hitpoints: 'constitution',
  range: 'ranged', pray: 'prayer', mage: 'magic', cook: 'cooking', wc: 'woodcutting', fletch: 'fletching', fish: 'fishing',
  fm: 'firemaking', craft: 'crafting', smith: 'smithing', mine: 'mining', herb: 'herblore', agi: 'agility', agil: 'agility',
  thieve: 'thieving', thiev: 'thieving', slay: 'slayer', farm: 'farming', rc: 'runecrafting', runecraft: 'runecrafting',
  hunt: 'hunter', con: 'construction', summ: 'summoning', dg: 'dungeoneering', dung: 'dungeoneering', div: 'divination',
  inv: 'invention', arch: 'archaeology', necro: 'necromancy' };
// A goal as cleanGoal keeps it, without its new id and the time it was made.
const kept = (x) => {
  const g = T.cleanGoal(x);
  if (!g) return g;
  const out = Object.assign({}, g);
  delete out.id;
  delete out.at;
  return out;
};

test.describe('skills', () => {
  test('every skill, by its name in any case, and by its short names', () => {
    for (const s of SKILLS) {
      expect(T.skillKey(s), s).toBe(s.toLowerCase());
      expect(T.skillKey(s.toUpperCase()), s).toBe(s.toLowerCase());
      expect(T.skillName(s.toLowerCase()), s).toBe(s);
    }
    for (const [short, key] of Object.entries(SHORT)) expect(T.skillKey(short), short).toBe(key);
    expect([T.skillKey('cake'), T.skillKey(''), T.skillKey(null)]).toEqual(['', '', '']);
  });

  test('a skill goal for every skill, typed either way round', () => {
    for (const s of SKILLS) {
      expect(T.parseGoal('50 ' + s)).toEqual({ kind: 'skill', skill: s.toLowerCase(), level: 50 });
      expect(T.parseGoal(s + ' 50')).toEqual({ kind: 'skill', skill: s.toLowerCase(), level: 50 });
    }
  });
});

test.describe('a line of text', () => {
  test('spaces made one, the ends cut, 80 letters at most unless it says otherwise; not text: nothing', () => {
    expect(T.line('  a \n\t b  ')).toBe('a b');
    expect(T.line('x'.repeat(100))).toHaveLength(80);
    expect(T.line('x'.repeat(100), 30)).toHaveLength(30);
    expect([T.line(5), T.line(null), T.line({})]).toEqual(['', '', '']);
    expect([T.cap1('abc'), T.cap1('')]).toEqual(['Abc', '']);
  });
});

test.describe('what is kept of a goal', () => {
  test('a level: its skill (also a short name), and a level from 1 to 120, rounded', () => {
    expect(kept({ kind: 'skill', skill: 'Thieving', level: 82 })).toEqual({ kind: 'skill', skill: 'thieving', level: 82 });
    expect(kept({ kind: 'skill', skill: 'wc', level: '61.6' })).toEqual({ kind: 'skill', skill: 'woodcutting', level: 62 });
    expect([1, 120].map((level) => kept({ kind: 'skill', skill: 'magic', level }).level)).toEqual([1, 120]);
    expect([0, 121, 'x', null].map((level) => kept({ kind: 'skill', skill: 'magic', level }))).toEqual([null, null, null, null]);
    expect(kept({ kind: 'skill', skill: 'cake', level: 50 })).toBeNull();
  });

  test('an area task: its area, tier, number and names; without a title it is "Task <number>"', () => {
    expect(kept({ kind: 'task', area: 'Ardougne', tier: 'Easy', task: 448, title: 'Yoink!' }))
      .toEqual({ kind: 'task', area: 'Ardougne', tier: 'easy', task: '448', tname: 'Easy', title: 'Yoink!' });
    expect(kept({ kind: 'task', area: 'Ardougne', tier: 'hard', tname: 'Hard', task: '9' }))
      .toEqual({ kind: 'task', area: 'Ardougne', tier: 'hard', task: '9', tname: 'Hard', title: 'Task 9' });
    expect(kept({ kind: 'task', area: 'Nowhere', tier: 'easy', task: '1' })).toBeNull();
    expect(kept({ kind: 'task', area: 'Ardougne', tier: '', task: '1' })).toBeNull();
    expect(kept({ kind: 'task', area: 'Ardougne', tier: 'easy' })).toBeNull();
    expect(kept({ kind: 'task', area: 'Ardougne', tier: 'easy', task: 0 }).task).toBe('0');
  });

  test('a tier: its area and tier; without a title it is the area and the tier', () => {
    expect(kept({ kind: 'tier', area: 'Lumbridge', tier: 'ELITE' })).toEqual({ kind: 'tier', area: 'Lumbridge', tier: 'elite', title: 'Lumbridge Elite' });
    expect(kept({ kind: 'tier', area: 'Lumbridge', tier: 'elite', title: 'My tier' }).title).toBe('My tier');
  });

  test('an achievement: its cape and id, a title, and its page', () => {
    expect(kept({ kind: 'cheevo', cape: 'mqc', cheevo: 2111, title: 'Advanced Sweeping', page: 'Advanced Sweeping' }))
      .toEqual({ kind: 'cheevo', cape: 'mqc', cheevo: '2111', title: 'Advanced Sweeping', page: 'Advanced Sweeping' });
    expect(kept({ kind: 'cheevo', cape: 'trim', cheevo: '7' })).toEqual({ kind: 'cheevo', cape: 'trim', cheevo: '7', title: 'Achievement 7' });
    expect(kept({ kind: 'cheevo', cape: 'cape', cheevo: '7' })).toBeNull();
    expect(kept({ kind: 'cheevo', cape: 'comp' })).toBeNull();
    expect(kept({ kind: 'cheevo', cape: 'comp', cheevo: 0 }).cheevo).toBe('0');
  });

  test('a quest, and a goal you wrote: a title is a must', () => {
    expect(kept({ kind: 'quest', title: " Cook's  Assistant " })).toEqual({ kind: 'quest', title: "Cook's Assistant" });
    expect(kept({ kind: 'quest' })).toBeNull();
    expect(kept({ kind: 'other', title: '' })).toBeNull();
    expect([kept(null), kept([]), kept('x'), kept({ kind: 'cake', title: 'x' })]).toEqual([null, null, null, null]);
  });

  test('an older item (a count and a name) and unlock become goals that say the same', () => {
    expect(kept({ kind: 'item', want: 1500, title: 'Vis wax' })).toEqual({ kind: 'other', title: '1,500 Vis wax' });
    expect(kept({ kind: 'item', want: 0, title: 'Vis wax' })).toEqual({ kind: 'other', title: 'Vis wax' });
    expect(kept({ kind: 'unlock', title: 'Ancient magicks' })).toEqual({ kind: 'other', title: 'Unlock Ancient magicks' });
  });

  test('its id, note, when it was made and done, and its wiki page', () => {
    const g = T.cleanGoal({ id: '  g7 ', kind: 'other', title: 'x', note: '  a  note ', at: 5, done: 9, wiki: 'Vis wax' });
    expect(g).toEqual({ id: 'g7', kind: 'other', title: 'x', note: 'a note', at: 5, done: 9, wiki: 'Vis wax' });
    const n = T.cleanGoal({ kind: 'other', title: 'x', note: '   ', at: -1, done: 0, wiki: 5 });
    expect(Object.keys(n).sort()).toEqual(['at', 'id', 'kind', 'title']);
    expect(n.id).toMatch(/^g/);
    expect(n.at).toBeGreaterThan(0);
    expect(T.cleanGoal({ kind: 'other', title: 'x', wiki: '' }).wiki).toBe('');
    expect(T.cleanGoal({ kind: 'quest', title: 'x', wiki: 'y' }).wiki).toBeUndefined();
    expect(T.cleanGoal({ kind: 'other', title: 'x', note: 'n'.repeat(200) }).note).toHaveLength(T.NOTE_MAX);
    expect(T.cleanGoal({ id: 'i'.repeat(50), kind: 'other', title: 'x' }).id).toHaveLength(40);
  });

  test('sub tasks: what they say, done, note and wiki page; four deep at most, 20 at most', () => {
    const g = T.cleanGoal({ kind: 'other', title: 'x', subs: [
      { id: 's1', title: ' a ', done: 3, note: 'n', wiki: 'W', subs: [{ title: 'b', subs: [{ title: 'c', subs: [{ title: 'd', subs: [{ title: 'e' }] }] }] }] },
      { title: '' }, 'text', null, { id: 's2', title: 'f', done: 0, note: ' ', wiki: 3 }] });
    expect(g.subs).toHaveLength(2);
    const [a, f] = g.subs;
    expect(Object.assign({}, a, { subs: undefined })).toEqual({ id: 's1', title: 'a', done: 3, note: 'n', wiki: 'W', subs: undefined });
    expect(f).toEqual({ id: 's2', title: 'f' });
    expect(a.subs[0].subs[0].subs[0].title).toBe('d');
    expect(a.subs[0].subs[0].subs[0].subs).toBeUndefined();
    expect(a.subs[0].id).toMatch(/^s/);
    const many = T.cleanGoal({ kind: 'other', title: 'x', subs: Array.from({ length: 25 }, (_, i) => ({ title: 'Sub ' + i })) });
    expect(many.subs.map((u) => u.title)).toEqual(Array.from({ length: 20 }, (_, i) => 'Sub ' + i));
    expect(T.cleanGoal({ kind: 'other', title: 'x', subs: 'no' }).subs).toBeUndefined();
  });

  test('a sub task that is a quest, tier, task or level is kept like a goal of that kind, without when it was made', () => {
    const g = T.cleanGoal({ kind: 'other', title: 'x', subs: [{ kind: 'quest', title: 'Q', at: 5 }, { kind: 'skill', skill: 'magic', level: 200 },
      { id: 'k', kind: 'skill', skill: 'magic', level: 50 }] });
    expect(g.subs).toEqual([{ id: expect.stringMatching(/^s/), kind: 'quest', title: 'Q' }, { id: 'k', kind: 'skill', skill: 'magic', level: 50 }]);
  });
});

test.describe('what you type', () => {
  test('"Task", "Achievement", "Tier" and "Quest" lines, with or without spaces around the colon', () => {
    const task = { kind: 'task', task: '448', title: 'Yoink!', area: 'Ardougne', tier: 'easy', tname: 'Easy' };
    expect(T.parseGoal('Task 448: Yoink! (Ardougne Easy)')).toEqual(task);
    expect(T.parseGoal('task 448 :Yoink!(ardougne easy)')).toEqual(task);
    expect(T.parseGoal('My Task 448: Yoink! (Ardougne Easy)')).toEqual({ kind: 'other', title: 'My Task 448: Yoink! (Ardougne Easy)' });
    expect(T.parseGoal('Task 448: Yoink! (Nowhere Easy) x').kind).toBe('other');
    const cheevo = { kind: 'cheevo', cape: 'mqc', cheevo: '2111', title: 'Advanced Sweeping' };
    expect(T.parseGoal('Achievement 2111: Advanced Sweeping (Master quest cape)')).toEqual(cheevo);
    expect(T.parseGoal('achievement 2111 :Advanced Sweeping(master quest cape)')).toEqual(cheevo);
    expect(T.parseGoal('An achievement 2111: Advanced Sweeping (Master quest cape)').kind).toBe('other');
    expect(T.parseGoal('Achievement 2111: Advanced Sweeping (No cape)').kind).toBe('other');
    const tier = { kind: 'tier', area: 'Ardougne', tier: 'hard', title: 'Ardougne Hard' };
    expect([T.parseGoal('Tier: Ardougne Hard'), T.parseGoal('tier :ardougne  hard'), T.parseGoal('Tier:Ardougne Hard')]).toEqual([tier, tier, tier]);
    expect(T.parseGoal('My tier: Ardougne Hard').kind).toBe('other');
    expect(T.parseGoal('Tier: Nowhere Hard').kind).toBe('other');
    expect([T.parseGoal('Quest: Dragon Slayer'), T.parseGoal('quest :Dragon Slayer'), T.parseGoal('Quest:Dragon Slayer')])
      .toEqual([1, 2, 3].map(() => ({ kind: 'quest', title: 'Dragon Slayer' })));
    expect(T.parseGoal('Side quest: Dragon Slayer').kind).toBe('other');
  });

  test('a level from 2 to 120; anything more on the line is a goal you wrote', () => {
    expect([T.parseGoal('2 magic').level, T.parseGoal('magic 120').level]).toEqual([2, 120]);
    for (const s of ['1 magic', 'magic 1', '121 magic', 'magic 121', '1000 magic', 'magic 99 now', 'now magic 99', 'get 99 magic']) {
      expect(T.parseGoal(s).kind, s).toBe('other');
    }
  });

  test('300 letters are read at most, spaces made one, and the first letter big', () => {
    expect(T.parseGoal('  buy   a rune  pickaxe ')).toEqual({ kind: 'other', title: 'Buy a rune pickaxe' });
    expect(T.parseGoal('y'.repeat(400)).title).toHaveLength(300);
  });
});

test.describe('a pasted list', () => {
  const titles = (gs) => gs.map((g) => [g.title || g.level, (g.subs || []).length ? titles(g.subs) : null, g.done || 0]);

  test('bullets, numbers and tick boxes are left out; [x] or [X] is done', () => {
    const r = T.parseOutline('- a\n* b\n+ c\n• d\n– e\n— f\n· g\n1. h\n2) i\n-j\n[x] k\n- [X] l\n[ ] m\n[] n\n-\n', 50);
    expect(titles(r.goals)).toEqual([['A', null, 0], ['B', null, 0], ['C', null, 0], ['D', null, 0], ['E', null, 0], ['F', null, 0], ['G', null, 0],
      ['H', null, 0], ['I', null, 0], ['-j', null, 0], ['K', null, 1], ['L', null, 1], ['M', null, 0], ['N', null, 0]]);
    expect(T.parseOutline('[x]k', 5).goals[0]).toEqual({ kind: 'other', title: 'K', done: 1 });
    expect(T.parseOutline('-  - x\n1.\tb', 5).goals.map((g) => g.title)).toEqual(['- x', 'B']);
  });

  test('a line further in is under the one above it; tabs are four spaces; lines with \\r\\n', () => {
    const r = T.parseOutline('a\r\n  b\r\n    c\r\n\td\n  e\nf\n', 50);
    expect(titles(r.goals)).toEqual([['A', [['B', [['C', null, 0], ['D', null, 0]], 0], ['E', null, 0]], 0], ['F', null, 0]]);
    expect([r.subs, r.left]).toEqual([4, 0]);
  });

  test('deeper than four: next to the deepest', () => {
    const r = T.parseOutline('a\n b\n  c\n   d\n    e\n     f\n      g', 5);
    expect(titles(r.goals)).toEqual([['A', [['B', [['C', [['D', [['E', null, 0], ['F', null, 0], ['G', null, 0]], 0]], 0]], 0]], 0]]);
  });

  test('room: goals past it are left, with what is under them; 20 sub tasks under one at most; subRoom: sub tasks in all', () => {
    const r = T.parseOutline('a\n b\nc\n d\ne', 2);
    expect(titles(r.goals)).toEqual([['A', [['B', null, 0]], 0], ['C', [['D', null, 0]], 0]]);
    expect([r.subs, r.left]).toEqual([2, 1]);
    const lots = T.parseOutline('a\n' + Array.from({ length: 22 }, (_, i) => ' s' + i).join('\n'), 5);
    expect([lots.goals[0].subs.length, lots.subs, lots.left]).toEqual([20, 20, 2]);
    const some = T.parseOutline('a\n b\n c\nd\n e', 5, 2);
    expect([titles(some.goals), some.subs, some.left]).toEqual([[['A', [['B', null, 0], ['C', null, 0]], 0], ['D', null, 0]], 2, 1]);
    expect(T.parseOutline('a', 0)).toEqual({ goals: [], subs: 0, left: 1 });
  });

  test('60,000 letters are read at most; nothing is nothing', () => {
    const r = T.parseOutline('a\n' + 'b'.repeat(59997) + '\nc', 5);
    expect(r.goals.map((g) => g.title.length)).toEqual([1, 300]);
    expect(T.parseOutline('a\n' + 'b'.repeat(59990) + '\nccccccccccccc', 5).goals.map((g) => g.title)).toEqual(['A', 'B'.padEnd(300, 'b'), 'Ccccccc']);
    expect([T.parseOutline(null, 5), T.parseOutline('', 5)]).toEqual([{ goals: [], subs: 0, left: 0 }, { goals: [], subs: 0, left: 0 }]);
  });
});
