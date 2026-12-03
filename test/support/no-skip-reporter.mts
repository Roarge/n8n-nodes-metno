// Test support only. Vitest loads this reporter for every run (see vitest.config.mts).
//
// It makes the run fail when any test or scenario ends as skipped, todo or pending, or when a
// test file collects no tests. The pull request guard also looks for skip and only markers in
// the text of test files, but text can be written in ways a pattern does not catch. This check
// looks at the results instead, so it holds however a test was skipped.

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
				`Test run failed: every test and scenario must run, and every test file must collect tests. Found ${problems.length} problem(s):`,
				...problems.map((problem) => `  - ${problem}`),
				'Remove the skip, todo or condition, or delete a file with no tests.',
				'',
			].join('\n'),
		);
	}
}
