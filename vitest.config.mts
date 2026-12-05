import { globSync } from 'node:fs';
import { quickpickle } from 'quickpickle';
import { defineConfig } from 'vitest/config';

import { projectStepFiles, unrunFeatureFiles } from './test/support/feature-projects.mts';

// Tests and step definitions use the .mts extension. The n8n lint configuration checks every
// *.ts file against the rules for shipped node code, which forbid import statements of packages
// such as vitest or node:https. Test code never ships, so it lives in .mts files that the type check
// still covers.
// Files ending in .ts are matched as well, so that a test is never silently left out. Such a
// file then fails lint with a message that points at the import.

// Loaded before every test file in every project. Any real network call fails the test.
const networkGuard = './test/support/network-guard.mts';

// Step definitions for the Gherkin scenarios: every file under features/steps/ and every *.steps.mts
// or *.steps.ts file under test/acceptance/. A project loads those of features/steps/, of the
// directories that test/support/feature-projects.mts lists, and of its own directory. The pull
// request check accepts step files only in the directory of the issue under test/acceptance/, where
// they must match the agreed tests.
const stepFiles = globSync(['features/steps/**/*.{mts,ts}', 'test/acceptance/**/*.steps.{mts,ts}']);

// Loaded before the step files in every project that runs feature files. Its wrapper around Given,
// When and Then refuses a regular expression with a capturing group inside another and fails a
// step whose function takes more parameters than the step gives it. See
// test/support/step-scope.mts.
const stepScope = './test/support/step-scope.mts';

// The setup files of a project that runs feature files, with what step-scope.mts is given. An empty
// ownDirectory stands for the project of features/.
function featureProject(ownDirectory: string) {
	const files = projectStepFiles(stepFiles, ownDirectory).map((file) => `./${file}`);
	const provide = { stepFileCount: files.length };
	return {
		setupFiles: [networkGuard, stepScope, ...files],
		provide: ownDirectory === '' ? provide : { ...provide, ownStepDirectory: ownDirectory },
	};
}

// Feature files are written as *.feature. A file under features/ or test/acceptance/ named
// *.feature.md, or *.feature in another letter case, would match none of the patterns below and
// never run, so the run stops when one exists.
const unrun = unrunFeatureFiles(globSync(['features/**/*', 'test/acceptance/**/*']));
if (unrun.length > 0) {
	throw new Error(`Feature files are written as *.feature, and these would not run: ${unrun.join(', ')}`);
}

// The directories under test/acceptance/ that hold feature files. The feature files of each run
// in a project of their own, where a step defined in that directory wins over the same text
// defined anywhere else. See test/support/step-scope.mts.
const acceptanceDirectories = [
	...new Set(globSync('test/acceptance/*/**/*.feature').map((file) => file.split(/[\\/]/)[2] as string)),
].sort();

// A tag name no feature file uses. See the QuickPickle options below.
const noTag = '@tag-behaviour-disabled';

export default defineConfig({
	// The plugin is set here and not in the projects, so that every project shares one Vite server
	// and each file is transformed once.
	plugins: [
		quickpickle({
			// No tag may invert a scenario's result or let it carry on after a failed step. A step
			// without a definition throws "Undefined" and fails the scenario. The skip and todo
			// tags (@skip, @todo, @wip) keep their meaning, so such a scenario ends as skipped and
			// the reporter below fails the run. QuickPickle merges arrays with its defaults item by
			// item, so an empty array would keep the default tags. A single string replaces them.
			failTags: noTag,
			softFailTags: noTag,
		}),
	],
	test: {
		// A focused test (.only) fails the run instead of hiding the rest of the suite.
		allowOnly: false,
		passWithNoTests: false,
		// The second reporter fails the run when any test ends as skipped, todo or pending, is
		// marked as expected to fail, or when a test file collects no tests.
		reporters: ['default', './test/support/no-skip-reporter.mts'],
		projects: [
			{
				test: {
					name: 'unit',
					include: ['test/**/*.test.{mts,ts}'],
					setupFiles: [networkGuard],
				},
			},
			{
				// Feature files under features/. The second pattern keeps a feature file placed directly
				// in test/acceptance/ from being left out, although the pull request check refuses one
				// there.
				test: {
					name: 'features',
					include: ['features/**/*.feature', 'test/acceptance/*.feature'],
					...featureProject(''),
				},
			},
			...acceptanceDirectories.map((directory) => ({
				test: {
					name: `features ${directory}`,
					include: [`test/acceptance/${directory}/**/*.feature`],
					...featureProject(`test/acceptance/${directory}/`),
				},
			})),
		],
	},
});
