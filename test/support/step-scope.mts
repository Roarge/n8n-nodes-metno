// Test support only. The first setup file after the network guard in every test project that loads
// step files (see vitest.config.mts). In the project of each directory test/acceptance/<issue-key>/,
// that directory is provided as ownStepDirectory. Every such project is also given stepPlaces, the
// order of places from test/support/feature-projects.mts.
//
// For the step files loaded after it, quickpickle is replaced by a copy whose Given, When and Then
// are wrapped by test/support/step-wrapper.mts. The wrapper refuses a regular expression with a
// capturing group inside another, fails a step whose function takes more parameters than the
// step gives it, refuses a priority outside the range it allows, lifts the priority of a
// definition written in the own directory, and adds the share of its place. Before every scenario,
// failWhenRefused fails it while a refused definition is kept, which also holds when the step file
// caught the error, and failWhenNotWrapped fails it when the project loads step files but none of
// their definitions came through the wrapper. After every step, explainAmbiguity rewrites
// QuickPickle's report of an ambiguous step so that it names the files and lines.
//
// Every step file is loaded for every feature file. quickpickle runs the definition with the
// highest priority among those whose pattern matches a step, and stops the scenario as ambiguous
// when two of them share that priority. So two issues whose agreed tests define the same step
// text would stop each other's scenarios. The lift breaks that tie for the feature files of one
// directory: a step defined in that directory wins over the same text defined anywhere else.
//
// The wrapper adds 1000000 to the priority of a definition written in the own directory, and a
// priority given to a definition is a whole number between -1000 and 1000, so the lift always
// wins. The file a definition comes from is read from the call stack, and it counts as written in
// the own directory when its path, relative to the top folder of the repository, begins with
// test/acceptance/<issue-key>/. In a project without ownStepDirectory nothing is lifted.
//
// A step that the own directory does not define runs with the definition of the highest declared
// priority. Between other places with equal declared priority, the share decides: features/steps/
// first, then the issue directories in the order in which they reached the default branch, then
// the rest by issue number. Two definitions in one directory that match a step with equal
// priority are still reported as ambiguous.
//
// This is a tiebreak between agreed tests and nothing more. It does not keep a pull request from
// redefining an agreed step. .github/scripts/pr-guard.sh refuses a pull request that adds, changes
// or deletes a feature or step file anywhere but in the issue's own directory under
// test/acceptance/, and the files there must match the agreed tests.

import { beforeEach, inject, vi } from 'vitest';

import { explainAmbiguity, failWhenNotWrapped, failWhenRefused, wrapStepDefinition } from './step-wrapper.mts';

declare module 'vitest' {
	export interface ProvidedContext {
		/** The directory test/acceptance/<issue-key>/ whose feature files the project runs. */
		ownStepDirectory?: string;
		/** The number of step files the project loads after this file. */
		stepFileCount?: number;
		/** The places of step files in the order that decides between equal priorities. */
		stepPlaces?: string[];
	}
}

const ownDirectory = inject('ownStepDirectory') ?? '';
const stepFileCount = inject('stepFileCount') ?? 0;
const places = inject('stepPlaces') ?? [];

vi.doMock('quickpickle', async (importOriginal) => {
	const quickpickle = await importOriginal<typeof import('quickpickle')>();
	quickpickle.AfterStep(async (state: { info: { errors: Error[] } }) => {
		const error = state.info.errors.at(-1);
		if (error !== undefined) error.message = explainAmbiguity(error.message);
	});
	return {
		...quickpickle,
		Given: wrapStepDefinition(quickpickle.Given, ownDirectory, places),
		When: wrapStepDefinition(quickpickle.When, ownDirectory, places),
		Then: wrapStepDefinition(quickpickle.Then, ownDirectory, places),
	};
});

beforeEach(() => {
	failWhenRefused();
	failWhenNotWrapped(stepFileCount);
});
