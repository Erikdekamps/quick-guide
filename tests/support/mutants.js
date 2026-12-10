// Which changes to the app no unit test notices. "npm run mutation" does both steps:
//   QG_NODE_TEST=1 stryker run          (stryker.config.js; writes reports/mutation/mutation.json)
//   node tests/support/mutants.js
// Stryker makes small changes ("mutants") to the app, one at a time, and runs the unit tests that run that code. A test
// that fails kills the mutant. One that survives is a change no test noticed: a test that runs the code, but does not
// check what it does. (Code no unit test runs is left out here: the browser tests and npm run coverage check that.)
// tests/mutants.json lists the mutants that survive now. A survivor that is not in that list fails, so new code comes
// with tests that check it. Like tests/coverage.json, the mutants themselves are compared, not how many there are.
// When survivors went away, save the new list, so they cannot come back:
//   npm run mutation -- --update   (or, without running Stryker again: node tests/support/mutants.js --update)
const fs = require('fs');
const path = require('path');
const { compareFile } = require('./coverage');

const root = path.resolve(__dirname, '..', '..');
const SAVED = path.join(root, 'tests', 'mutants.json');
const REPORT = path.join(root, 'reports', 'mutation', 'mutation.json');

const short = (t) => t.replace(/\s+/g, ' ').trim().slice(0, 80);
// The code a mutant changed: from its start to its end (lines and columns count from 1).
function original(src, loc) {
  const lines = src.split('\n');
  if (loc.start.line === loc.end.line) return lines[loc.start.line - 1].slice(loc.start.column - 1, loc.end.column - 1);
  return [lines[loc.start.line - 1].slice(loc.start.column - 1)].concat(lines.slice(loc.start.line, loc.end.line - 1),
    [lines[loc.end.line - 1].slice(0, loc.end.column - 1)]).join('\n');
}

// The survivors in a Stryker report, per file: { file: [{ line, text }] }. Every file Stryker changed is there, also
// one without survivors. text: what kind of change, the code, and what it became.
function survivors(report) {
  const out = {};
  for (const name of Object.keys(report.files).sort()) {
    const f = report.files[name];
    out[name] = f.mutants.filter((m) => m.status === 'Survived')
      .sort((a, b) => a.location.start.line - b.location.start.line || a.location.start.column - b.location.start.column)
      .map((m) => ({ line: m.location.start.line, text: m.mutatorName + ': ' + short(original(f.source, m.location)) + ' → ' + short(m.replacement || '') }));
  }
  return out;
}

// Everything against tests/mutants.json. saved: { file: [text] }, now: { file: [{ line, text }] }, exists: is a file
// still there? Returns { problems: lines to print (none: fine), gone: how many saved survivors are no more }.
function compare(saved, now, exists) {
  const problems = [];
  let gone = 0;
  for (const name of Object.keys(now)) {
    const r = compareFile(saved[name] || [], now[name]);
    gone += r.gone;
    if (!r.added.length) continue;
    problems.push('✗ ' + name + ': ' + r.added.length + (r.added.length === 1 ? ' new change' : ' new changes') + ' that no unit test notices. ' +
      'Test what the code does, or explain in the pull request why not:');
    for (const m of r.added) problems.push('    line ' + m.line + ': ' + m.text);
  }
  for (const name of Object.keys(saved)) if (!now[name]) gone += exists(name) ? 0 : saved[name].length;
  return { problems, gone };
}

module.exports = { original, survivors, compare };

if (require.main === module) {
  if (!fs.existsSync(REPORT)) {
    console.log('✗ No report: run npm run mutation (it runs Stryker first).');
    process.exit(1);
  }
  const report = JSON.parse(fs.readFileSync(REPORT, 'utf8')), now = survivors(report);
  for (const name of Object.keys(now)) {
    const all = report.files[name].mutants, ran = all.filter((m) => m.status !== 'NoCoverage' && m.status !== 'Ignored');
    console.log(name + ': ' + ran.length + ' of ' + all.length + ' mutants in code the unit tests run, ' + now[name].length + ' survive');
  }

  if (process.argv.includes('--update')) {
    const out = {};
    for (const name of Object.keys(now)) out[name] = now[name].map((m) => m.text);
    fs.writeFileSync(SAVED, JSON.stringify(out, null, 1) + '\n');
    console.log('\nSaved tests/mutants.json.');
    process.exit(0);
  }

  const saved = fs.existsSync(SAVED) ? JSON.parse(fs.readFileSync(SAVED, 'utf8')) : {};
  const r = compare(saved, now, (name) => fs.existsSync(path.join(root, name)));
  console.log('');
  if (r.problems.length) {
    console.log(r.problems.join('\n'));
    console.log('\nOnly when it is right that a change goes unnoticed: npm run mutation -- --update, and commit tests/mutants.json.');
    process.exit(1);
  }
  console.log(r.gone ? '✓ No new change that no unit test notices. ' + r.gone + ' of the survivors in tests/mutants.json are gone: save that with npm run mutation -- --update'
    : '✓ No new change that no unit test notices.');
}
