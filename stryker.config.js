// Mutation tests: npm run mutation. Stryker makes small changes ("mutants") to the app's code, such as `<` into `<=`
// or `&&` into `||`, and runs the unit tests against each one. A test that fails kills the mutant. A mutant that
// survives is a change no test noticed. tests/support/mutants.js then checks the survivors against tests/mutants.json.
//
// The unit tests that load the app run here in plain Node (QG_NODE_TEST=1, see tests/unit/load.js), and only the
// ones that run the changed code. main.js is left out: it starts the app, and only the browser tests run it.
// Report: reports/mutation/index.html (every mutant, and which test killed it).
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
module.exports = {
  testRunner: 'tap',
  tap: { testFiles: ['tests/unit/app.spec.js', 'tests/unit/wiki.spec.js'] },
  mutate: ['js/**/*.js', '!js/app/main.js'],
  coverageAnalysis: 'perTest',
  ignoreStatic: true,
  reporters: ['clear-text', 'progress', 'html', 'json'],
  // The survivors are listed by tests/support/mutants.js, only the new ones.
  clearTextReporter: { reportMutants: false, reportTests: false },
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  tempDirName: '.stryker-tmp',
  cleanTempDir: 'always'
};
