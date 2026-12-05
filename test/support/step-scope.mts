// Test support only. The first setup file after the network guard in every test project that loads
// step files (see vitest.config.mts). In the project of each directory test/acceptance/<issue-key>/,
// that directory is provided as ownStepDirectory.
//
// For the step files loaded after it, quickpickle is replaced by a copy whose Given, When and Then
// are wrapped by test/support/step-wrapper.mts. The wrapper refuses a regular expression with a
// capturing group inside another, fails a step whose function takes more parameters than the
// step gives it, refuses a priority outside the range it allows, and lifts the priority of a
// definition written in the own directory. Before every scenario, failWhenRefused fails it while a
// refused definition is kept, which also holds when the step file caught the error, and
// failWhenNotWrapped fails it when the project loads step files but none of their definitions came
// through the wrapper. After every step, explainStepError rewrites QuickPickle's report of a step
// without a definition, or with two of the same priority, so that it says where they come from.
//
// A project loads the step files of features/steps/, of the directories that
// test/support/feature-projects.mts lists, and of its own directory (see vitest.config.mts).
// quickpickle runs the definition with the highest priority among those whose pattern matches a
// step, and stops the scenario as ambiguous when two of them share that priority. The lift breaks
// that tie for the feature files of one directory: a step defined in that directory wins over the
// same text defined anywhere else.
//
// The wrapper adds 1000000 to the priority of a definition written in the own directory, and a
// priority given to a definition lies between -1000 and 1000, so the lift always wins. The file a definition comes from is read from the call stack, and it counts as written in
// the own directory when its path, relative to the top folder of the repository, begins with
// test/acceptance/<issue-key>/. In a project without ownStepDirectory nothing is lifted.
//
// This is a tiebreak between agreed tests and nothing more. It does not keep a pull request from
// redefining an agreed step. .github/scripts/pr-guard.sh refuses a pull request that adds, changes
// or deletes a feature or step file anywhere but in the issue's own directory under
// test/acceptance/, and the files there must match the agreed tests.

import { beforeEach, inject, vi } from 'vitest';

import { explainStepError, failWhenNotWrapped, failWhenRefused, wrapStepDefinition } from './step-wrapper.mts';

declare module 'vitest' {
	export interface ProvidedContext {
		/** The directory test/acceptance/<issue-key>/ whose feature files the project runs. */
		ownStepDirectory?: string;
		/** The number of step files the project loads after this file. */
		stepFileCount?: number;
	}
}

const ownDirectory = inject('ownStepDirectory') ?? '';
const stepFileCount = inject('stepFileCount') ?? 0;

vi.doMock('quickpickle', async (importOriginal) => {
	const quickpickle = await importOriginal<typeof import('quickpickle')>();
	quickpickle.AfterStep(async (state: { info: { errors: Error[] } }) => {
		const error = state.info.errors.at(-1);
		if (error !== undefined) error.message = explainStepError(error.message, ownDirectory);
	});
	return {
		...quickpickle,
		Given: wrapStepDefinition(quickpickle.Given, ownDirectory),
		When: wrapStepDefinition(quickpickle.When, ownDirectory),
		Then: wrapStepDefinition(quickpickle.Then, ownDirectory),
	};
});

beforeEach(() => {
	failWhenRefused();
	failWhenNotWrapped(stepFileCount);
});
