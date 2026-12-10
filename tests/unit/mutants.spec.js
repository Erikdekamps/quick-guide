// The mutation check (tests/support/mutants.js): which changes to the app no unit test notices, compared with the saved
// list in tests/mutants.json. A new survivor must fail, also when another one went away.
const { test, expect } = require('@playwright/test');
const M = require('../support/mutants');

const at = (line, text) => ({ line, text });
const yes = () => true, no = () => false;
const loc = (l1, c1, l2, c2) => ({ start: { line: l1, column: c1 }, end: { line: l2, column: c2 } });

test.describe('the survivors in a Stryker report', () => {
  test('the code a mutant changed: on one line, or over more lines', () => {
    const src = 'if (a < b) {\n  go();\n}\n';
    expect(M.original(src, loc(1, 5, 1, 10))).toBe('a < b');
    expect(M.original(src, loc(1, 12, 3, 2))).toBe('{\n  go();\n}');
  });

  test('only survivors, in the order of the file, with what kind of change, the code and what it became', () => {
    const source = 'if (a < b) {\n  go();\n}\n';
    const report = { files: {
      'js/b.js': { source, mutants: [
        { mutatorName: 'BlockStatement', replacement: '{}', status: 'Survived', location: loc(1, 12, 3, 2) },
        { mutatorName: 'EqualityOperator', replacement: 'a <= b', status: 'Survived', location: loc(1, 5, 1, 10) },
        { mutatorName: 'ConditionalExpression', replacement: 'true', status: 'Killed', location: loc(1, 5, 1, 10) },
        { mutatorName: 'ConditionalExpression', replacement: 'false', status: 'NoCoverage', location: loc(1, 5, 1, 10) }] },
      'js/a.js': { source: 'x();\n', mutants: [{ mutatorName: 'BlockStatement', replacement: '{}', status: 'Timeout', location: loc(1, 1, 1, 5) }] }
    } };
    const now = M.survivors(report);
    expect(Object.keys(now)).toEqual(['js/a.js', 'js/b.js']);
    expect(now['js/a.js']).toEqual([]);
    expect(now['js/b.js']).toEqual([at(1, 'EqualityOperator: a < b → a <= b'), at(1, 'BlockStatement: { go(); } → {}')]);
  });

  test('long code is cut at 80 characters; a mutant that removes code becomes nothing', () => {
    const source = 'call(' + '1, '.repeat(40) + '2);\n';
    const report = { files: { 'js/a.js': { source, mutants: [{ mutatorName: 'ArrayDeclaration', status: 'Survived', location: loc(1, 1, 1, source.length) }] } } };
    const [m] = M.survivors(report)['js/a.js'];
    expect(m.text).toBe('ArrayDeclaration: ' + source.trim().slice(0, 80) + ' → ');
  });
});

test.describe('against tests/mutants.json', () => {
  test('nothing new: fine', () => {
    expect(M.compare({ 'js/a.js': ['x', 'y'] }, { 'js/a.js': [at(3, 'x'), at(9, 'y')] }, yes)).toEqual({ problems: [], gone: 0 });
    expect(M.compare({}, {}, yes)).toEqual({ problems: [], gone: 0 });
  });

  test('a new survivor fails, with its line, also when another one went away', () => {
    const r = M.compare({ 'js/a.js': ['x', 'y'] }, { 'js/a.js': [at(3, 'x'), at(9, 'fresh')] }, yes);
    expect(r.problems).toEqual(['✗ js/a.js: 1 new change that no unit test notices. Test what the code does, or explain in the pull request why not:',
      '    line 9: fresh']);
    expect(r.gone).toBe(1);
    expect(M.compare({}, { 'js/n.js': [at(1, 'p'), at(2, 'q')] }, yes).problems[0]).toMatch(/^✗ js\/n\.js: 2 new changes /);
  });

  test('the same survivor twice: each saved one stands for one', () => {
    expect(M.compare({ 'js/a.js': ['x'] }, { 'js/a.js': [at(3, 'x'), at(4, 'x')] }, yes).problems).toHaveLength(2);
  });

  test('survivors that went away are counted, also of a file that is gone; a file Stryker skipped keeps its list', () => {
    expect(M.compare({ 'js/a.js': ['x', 'y'] }, { 'js/a.js': [] }, yes)).toEqual({ problems: [], gone: 2 });
    expect(M.compare({ 'js/old.js': ['x'] }, {}, no)).toEqual({ problems: [], gone: 1 });
    expect(M.compare({ 'js/a.js': ['x'] }, {}, yes)).toEqual({ problems: [], gone: 0 });
  });
});
