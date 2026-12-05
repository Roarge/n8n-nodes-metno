// Test support only. The first setup file after the network guard in the test project of each
// directory test/acceptance/<issue-key>/, which provides that directory as ownStepDirectory (see
// vitest.config.mts).
//
// Every step file is loaded for every feature file. quickpickle runs the definition with the
// highest priority among those whose pattern matches a step, and stops the scenario as ambiguous
// when two of them share that priority. So two issues whose agreed tests define the same step
// text would stop each other's scenarios. This file breaks that tie for the feature files of one
// directory: a step defined in that directory wins over the same text defined anywhere else.
//
// For the step files loaded after it, quickpickle is replaced by a copy whose Given, When and
// Then add 1000000 to the priority of a definition written in the own directory. The file a
// definition comes from is read from the call stack. Other definitions keep their priority, so a
// feature file can use a step that only another directory defines, and two other directories
// that define the same text are still reported as ambiguous.
//
// This is a tiebreak between agreed tests and nothing more. It does not keep a pull request from
// redefining an agreed step. .github/scripts/pr-guard.sh does that: it refuses a pull request that
// adds, changes or deletes a feature or step file anywhere but in the issue's own directory under
// test/acceptance/, and the files there must match the agreed tests.

import { inject, vi } from 'vitest';

declare module 'vitest' {
	export interface ProvidedContext {
		/** The directory test/acceptance/<issue-key>/ whose feature files the project runs. */
		ownStepDirectory?: string;
	}
}

const ownDirectory = `/${inject('ownStepDirectory')}`;
const ownDirectoryLift = 1_000_000;

// The first file on the call stack other than this one, with forward slashes.
function callingFile(): string {
	const frames = (new Error().stack ?? '').split('\n').slice(1).map((frame) => frame.replaceAll('\\', '/'));
	return frames.find((frame) => !frame.includes('/test/support/step-scope.mts')) ?? '';
}

vi.doMock('quickpickle', async (importOriginal) => {
	const quickpickle = await importOriginal<typeof import('quickpickle')>();
	const lifted =
		(define: typeof quickpickle.Given): typeof quickpickle.Given =>
		(pattern, f, priority = 0) => {
			define(pattern, f, callingFile().includes(ownDirectory) ? priority + ownDirectoryLift : priority);
		};
	return {
		...quickpickle,
		Given: lifted(quickpickle.Given),
		When: lifted(quickpickle.When),
		Then: lifted(quickpickle.Then),
	};
});
