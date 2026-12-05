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
// definition comes from is read from the call stack, and it counts as written in the own directory
// when its path, relative to the top folder of the repository, begins with
// test/acceptance/<issue-key>/. Other definitions keep their priority, so a feature file can use a
// step that only another directory defines, and two other directories that define the same text
// are still reported as ambiguous.
//
// This is a tiebreak between agreed tests and nothing more. It does not keep a pull request from
// redefining an agreed step. .github/scripts/pr-guard.sh refuses a pull request that adds, changes
// or deletes a feature or step file anywhere but in the issue's own directory under
// test/acceptance/, and the files there must match the agreed tests. Code that is not a step file,
// such as the code of the node, can still define steps at run time.

import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inject, vi } from 'vitest';

declare module 'vitest' {
	export interface ProvidedContext {
		/** The directory test/acceptance/<issue-key>/ whose feature files the project runs. */
		ownStepDirectory?: string;
	}
}

const ownDirectory = inject('ownStepDirectory') ?? '';
const ownDirectoryLift = 1_000_000;
const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const thisFile = 'test/support/step-scope.mts';

// The file of a call stack line such as "at name (/path/file.mts:12:3)" or
// "at file:///path/file.mts:12:3", relative to the top folder of the repository and with forward
// slashes, or undefined for a line that names no file.
function fileOf(frame: string): string | undefined {
	const location = /^\s*at (?:.*\()?(.+?):\d+:\d+\)?$/.exec(frame)?.[1];
	if (location === undefined) return undefined;
	const file = location.startsWith('file:') ? fileURLToPath(location) : location;
	return relative(repositoryRoot, file).replaceAll('\\', '/');
}

// The first file on the call stack other than this one.
function callingFile(): string {
	const files = (new Error().stack ?? '').split('\n').map(fileOf);
	return files.find((file) => file !== undefined && file !== thisFile) ?? '';
}

vi.doMock('quickpickle', async (importOriginal) => {
	const quickpickle = await importOriginal<typeof import('quickpickle')>();
	const lifted =
		(define: typeof quickpickle.Given): typeof quickpickle.Given =>
		(pattern, f, priority = 0) => {
			const own = ownDirectory !== '' && callingFile().startsWith(ownDirectory);
			define(pattern, f, own ? priority + ownDirectoryLift : priority);
		};
	return {
		...quickpickle,
		Given: lifted(quickpickle.Given),
		When: lifted(quickpickle.When),
		Then: lifted(quickpickle.Then),
	};
});
