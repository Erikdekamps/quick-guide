// Mutation tests: npm run mutation. Report: reports/mutation/index.html.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
module.exports = {
  testRunner: 'tap',
  tap: { testFiles: ['tests/unit/app.spec.js', 'tests/unit/wiki.spec.js', 'tests/unit/todo-data.spec.js', 'tests/unit/core.spec.js'] },
  mutate: ['js/**/*.js', '!js/app/main.js'],
  coverageAnalysis: 'perTest',
  ignoreStatic: true,
  reporters: ['clear-text', 'progress', 'html', 'json'],
  clearTextReporter: { reportMutants: false, reportTests: false },
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  tempDirName: '.stryker-tmp',
  cleanTempDir: 'always'
};
