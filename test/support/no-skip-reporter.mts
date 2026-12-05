// Test support only. Vitest loads this reporter for every run (see vitest.config.mts).
//
// It makes the run fail when any test or scenario ends as skipped, todo or pending, when a test is
// marked as expected to fail (test.fails), or when a test file collects no tests. The pull request
// guard also looks for skip, only and fails markers in the text of test files, but text can be
// written in ways a pattern does not catch. This check looks at the results and the options of
// each test instead, so it holds however a test was skipped or marked.

import type { Reporter, TestModule } from 'vitest/node';

export default class NoSkipReporter implements Reporter {
	onTestRunEnd(testModules: ReadonlyArray<TestModule>): void {
		const problems: string[] = [];

		for (const testModule of testModules) {
			const file = testModule.relativeModuleId;
			const tests = [...testModule.children.allTests()];

			if (tests.length === 0) {
				problems.push(`${file}: the file collects no tests`);
				continue;
			}

			for (const test of tests) {
				// A test marked as expected to fail passes when it fails, so its state says nothing.
				if (test.options.fails === true) {
					problems.push(`${file} > ${test.fullName}: marked as expected to fail`);
					continue;
				}
				const state = test.result().state;
				if (state === 'passed' || state === 'failed') continue;
				const reason = test.options.mode === 'todo' ? 'todo' : state;
				problems.push(`${file} > ${test.fullName}: ${reason}`);
			}
		}

		if (problems.length === 0) return;

		process.exitCode = 1;
		console.error(
			[
				'',
				`Test run failed: every test and scenario must run and be expected to pass, and every test file must collect tests. Found ${problems.length} problem(s):`,
				...problems.map((problem) => `  - ${problem}`),
				'Remove the skip, todo, fails marker or condition, or delete a file with no tests.',
				'',
			].join('\n'),
		);
	}
}
