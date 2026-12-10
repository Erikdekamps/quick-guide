// The CRAP check: tests/support/crap.js.
const { test, expect } = require('@playwright/test');
const C = require('../support/crap');

// ran: every character of src ran, or none did.
const all = (src) => new Uint8Array(src.length).fill(1);
const none = (src) => new Uint8Array(src.length);

test.describe('complexity and names', () => {
  test('1, and 1 more for each if, ?:, &&, ||, ??, loop, case and catch', () => {
    const src = 'function f(a, b) {\n  if (a && b) return 1;\n  for (;;) { break; }\n  while (a) a--;\n  try { g(); } catch (e) { h(); }\n' +
      '  switch (a) { case 1: return 2; default: return 3; }\n  return a ? b ?? 4 : 5;\n}\n';
    expect(C.analyze(src).map((f) => [f.name, f.complexity])).toEqual([['f', 9]]);
  });

  test('the name: its own, its variable or property, what it is passed to, inside the function it is in, or (file)', () => {
    const src = '(function () {\n  var a = function () {};\n  var o = { b: () => 1 };\n  x.c = function () {};\n' +
      '  function d() { list.forEach(function () {}); list.forEach(function () {}); el.addEventListener("click", () => 2); }\n' +
      '  run(function () {});\n})();\n';
    expect(C.scores(src, all(src)).map((s) => s.name)).toEqual(['(file)', 'a', 'b', 'c', 'd', 'd > forEach()', 'd > forEach() #2',
      "d > addEventListener('click')", 'run()']);
  });

  test('a function nobody names, in another one nobody names', () => {
    expect(C.analyze('[1].map(function () { return [2].map(function () {}); });').map((f) => f.name)).toEqual(['map()', 'map() > map()']);
  });
});

test.describe('the score', () => {
  test('complexity² × (1 − coverage)³ + complexity', () => {
    expect([C.crap(1, 1), C.crap(4, 0), C.crap(4, 0.5), C.crap(10, 1)]).toEqual([1, 20, 6, 10]);
  });

  test('coverage: the share of its own statements and branches that ran', () => {
    const src = 'function f(a) {\n  if (a) {\n    g();\n  } else {\n    h();\n  }\n}\n';
    const ran = all(src);
    ran.fill(0, src.indexOf('{\n    h'), src.length);
    const [s] = C.scores(src, ran);
    expect([s.complexity, s.coverage, s.line]).toEqual([2, 0.6, 1]);
    expect(C.scores(src, none(src))[0].crap).toBe(6);
    expect(C.scores('var f = () => 1;', all('var f = () => 1;'))[0].coverage).toBe(1);
    expect(C.scores('var f = () => {};', none('var f = () => {};'))[0].coverage).toBe(0);
  });
});

test.describe('against tests/crap.json', () => {
  const at = (name, crap, complexity) => ({ name, line: 7, complexity: complexity || crap, coverage: 1, crap });
  const msg = (key, crap, cx, was) => '✗ ' + key + ' (line 7): CRAP ' + crap + (was ? ', was ' + was : '') + ' (complexity ' + cx + ', 100% run). Split it, or test it.';

  test('at the limit or under: fine, and not saved', () => {
    expect(C.check({ 'js/a.js': [at('f', C.MAX), at('g', 2)] }, {})).toEqual({ problems: [], over: {} });
  });

  test('over the limit fails, unless it is saved with that score or a higher one', () => {
    const now = { 'js/a.js': [at('f', 20), at('g', 21), at('h', 22)] };
    const r = C.check(now, { 'js/a.js f': 20, 'js/a.js g': 20.5 });
    expect(r.problems).toEqual([msg('js/a.js g', 21, 21, 20.5), msg('js/a.js h', 22, 22)]);
    expect(r.over).toEqual({ 'js/a.js f': 20, 'js/a.js g': 21, 'js/a.js h': 22 });
    expect(C.check(now, { 'js/a.js f': 25, 'js/a.js g': 21, 'js/a.js h': 30 }).problems).toEqual([]);
  });
});
