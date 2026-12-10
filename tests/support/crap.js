// The CRAP score of every function of the app, from what npm run coverage saved:
//   npm run crap                 after npm run coverage
//   npm run crap -- --update     saves the scores over the limit in tests/crap.json
// CRAP = complexity² × (1 − coverage)³ + complexity. complexity: 1 + every if, ?:, &&, ||, ??, loop, case and catch.
// coverage: the share of the function's own statements and branches that a test ran.
// A function over MAX fails, unless tests/crap.json lists it with a score it does not go over.
const fs = require('fs');
const path = require('path');
const espree = require('espree');
const { ranIn } = require('./coverage');

const root = path.resolve(__dirname, '..', '..');
const SAVED = path.join(root, 'tests', 'crap.json');
const MAX = 15;

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

function decisions(node) {
  switch (node.type) {
    case 'IfStatement': case 'ConditionalExpression': case 'ForStatement': case 'ForInStatement': case 'ForOfStatement':
    case 'WhileStatement': case 'DoWhileStatement': case 'CatchClause': case 'LogicalExpression':
      return 1;
    case 'SwitchCase':
      return node.test ? 1 : 0;
    default:
      return 0;
  }
}

function arms(node) {
  switch (node.type) {
    case 'IfStatement': case 'ConditionalExpression':
      return [node.consequent, node.alternate];
    case 'LogicalExpression':
      return [node.right];
    case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': case 'WhileStatement': case 'DoWhileStatement': case 'CatchClause':
      return [node.body];
    case 'SwitchCase':
      return node.consequent.slice(0, 1);
    default:
      return [];
  }
}

const isStatement = (node) => /(Statement|Declaration)$/.test(node.type) && node.type !== 'BlockStatement';

function nameOf(fn, parent) {
  const key = (k) => (k.type === 'Identifier' ? k.name : k.type === 'Literal' ? String(k.value) : '[computed]');
  if (fn.id) return fn.id.name;
  if (parent && parent.type === 'Property') return key(parent.key);
  if (parent && parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier') return parent.id.name;
  if (parent && parent.type === 'AssignmentExpression' && parent.left.type === 'MemberExpression') return key(parent.left.property);
  if (parent && parent.type === 'CallExpression' && parent.callee !== fn) {
    const c = parent.callee, first = parent.arguments[0];
    const callee = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' ? key(c.property) : 'call';
    return callee + '(' + (first && first.type === 'Literal' && typeof first.value === 'string' ? "'" + first.value + "'" : '') + ')';
  }
  if (parent && parent.type === 'CallExpression' && parent.callee === fn) return '(file)';
  return '(anonymous)';
}

// Every function in a file: [{ name, line, start, complexity, points }]. points: where its statements and arms start.
function analyze(src) {
  const out = [];
  (/** @param {any} node @param {any} parent @param {any} fn */ function visit(node, parent, fn) {
    if (!node || typeof node.type !== 'string') return;
    if (FUNCTIONS.has(node.type)) {
      const own = nameOf(node, parent), named = node.id || (parent && /^(Property|VariableDeclarator|AssignmentExpression)$/.test(parent.type));
      const name = !named && fn && !/^\(/.test(fn.name) ? fn.name + ' > ' + own : own;
      fn = { name, line: node.loc.start.line, start: node.start, complexity: 1, points: [] };
      out.push(fn);
      if (node.type === 'ArrowFunctionExpression' && node.expression) fn.points.push(node.body.start);
    } else if (fn) {
      fn.complexity += decisions(node);
      if (isStatement(node)) fn.points.push(node.start);
      for (const a of arms(node)) if (a) fn.points.push(a.start);
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'loc' || k === 'range' || k === 'parent') continue;
      if (Array.isArray(v)) v.forEach((c) => visit(c, node, fn));
      else if (v && typeof v.type === 'string') visit(v, node, fn);
    }
  })(espree.parse(src, { ecmaVersion: 'latest', loc: true, range: true }), null, null);
  for (const fn of out) {
    if (!fn.points.length) fn.points.push(fn.start);
    fn.points = [...new Set(fn.points)];
  }
  return out;
}

const crap = (complexity, coverage) => complexity ** 2 * (1 - coverage) ** 3 + complexity;
const round = (n) => Math.round(n * 10) / 10;

// The scores of a file. ran: one entry per character, 1 where a test ran it. A name the file has more than once gets #2, #3.
function scores(src, ran) {
  const seen = {};
  return analyze(src).map((fn) => {
    const n = seen[fn.name] = (seen[fn.name] || 0) + 1;
    const coverage = fn.points.filter((p) => ran[p]).length / fn.points.length;
    return { name: n > 1 ? fn.name + ' #' + n : fn.name, line: fn.line, complexity: fn.complexity, coverage, crap: round(crap(fn.complexity, coverage)) };
  });
}

// now: { file: [score] }, saved: { 'file name': crap }. Returns { problems, over: { 'file name': crap } }.
function check(now, saved) {
  const over = {}, problems = [];
  for (const file of Object.keys(now)) {
    for (const s of now[file]) {
      if (s.crap <= MAX) continue;
      const key = file + ' ' + s.name;
      over[key] = s.crap;
      if (saved[key] !== undefined && s.crap <= saved[key]) continue;
      problems.push('✗ ' + key + ' (line ' + s.line + '): CRAP ' + s.crap + (saved[key] !== undefined ? ', was ' + saved[key] : '') +
        ' (complexity ' + s.complexity + ', ' + Math.round(s.coverage * 100) + '% run). Split it, or test it.');
    }
  }
  return { problems, over };
}

module.exports = { MAX, analyze, crap, scores, check };

if (require.main === module) {
  const files = ranIn(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'coverage'), now = {};
  for (const name of Object.keys(files).sort()) now[name] = scores(files[name].src, files[name].ran);
  const all = Object.entries(now).flatMap(([file, list]) => list.map((s) => Object.assign({ file }, s))).sort((a, b) => b.crap - a.crap);
  console.log('CRAP  cx  run   function');
  for (const s of all.slice(0, 15)) console.log(String(s.crap).padEnd(6) + String(s.complexity).padEnd(4) + (Math.round(s.coverage * 100) + '%').padEnd(6) + s.file + ':' + s.line + ' ' + s.name);
  const saved = fs.existsSync(SAVED) ? JSON.parse(fs.readFileSync(SAVED, 'utf8')) : {};
  const r = check(now, saved);
  console.log('\n' + all.length + ' functions, ' + Object.keys(r.over).length + ' over ' + MAX + '.');
  if (process.argv.includes('--update')) {
    fs.writeFileSync(SAVED, JSON.stringify(r.over, null, 1) + '\n');
    console.log('Saved tests/crap.json.');
    process.exit(0);
  }
  if (r.problems.length) {
    console.log('\n' + r.problems.join('\n'));
    console.log('\nOnly when it is right: npm run crap -- --update, and commit tests/crap.json.');
    process.exit(1);
  }
  console.log('✓ No function over ' + MAX + ' that is not in tests/crap.json, and none got worse.');
}
