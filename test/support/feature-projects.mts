// Test support only. What vitest.config.mts needs to set up the projects that run feature files.
//
// The project of a directory test/acceptance/<issue-key>/ loads the step files of features/steps/,
// of the directories in sharedStepDirectories and of its own directory, and no others. The project
// of features/ loads those of features/steps/ and of sharedStepDirectories.
//
// sharedStepDirectories is the set of issue directories that were on the default branch when this
// rule came in. Some of their feature files use steps that another of them defines, so their step
// files stay loaded in every project. The set is not extended. The step files of any other
// directory are loaded only in its own project, so a directory that arrives later cannot change
// what the feature files of another directory run, and it cannot use a step that only such a
// directory defines.
//
// Within a project a definition in the own directory wins over every other definition of the same
// text, whatever the priorities (see test/support/step-wrapper.mts). Between the other definitions
// the highest declared priority wins, and two that share it stop the step as ambiguous. On the
// default branch when the set was made, every step that several definitions match was set apart
// in one of these two ways, so the shared directories need no further rule among themselves.
// A later version of the tests of a shared directory is still loaded in every project, so a new
// definition there with a higher priority would take a step over in the other projects.

/** The issue directories whose step files every project loads. Not extended. */
export const sharedStepDirectories: ReadonlySet<string> = new Set([
	'ROA-6',
	'ROA-7',
	'ROA-8',
	'ROA-9',
	'ROA-10',
	'ROA-11',
	'ROA-12',
	'ROA-13',
	'ROA-17',
	'ROA-18',
	'ROA-19',
	'ROA-21',
	'ROA-22',
	'ROA-23',
	'ROA-24',
	'ROA-29',
	'ROA-31',
	'ROA-67',
]);

const sharedPlaces = ['features/steps/', ...[...sharedStepDirectories].map((key) => `test/acceptance/${key}/`)];

/**
 * The step files, of those given, that the project of <ownDirectory> loads: those of features/steps/
 * and of the shared directories, and those of <ownDirectory>, such as test/acceptance/ROA-20/. An
 * empty <ownDirectory> stands for the project of features/.
 */
export function projectStepFiles(stepFiles: readonly string[], ownDirectory: string): string[] {
	const places = ownDirectory === '' ? sharedPlaces : [...sharedPlaces, ownDirectory];
	return stepFiles.filter((file) => {
		const path = file.replaceAll('\\', '/');
		return places.some((place) => path.startsWith(place));
	});
}

/**
 * Feature files are written as *.feature. A file named *.feature.md, or *.feature in another letter
 * case, would match no project and never run.
 */
export function unrunFeatureFiles(files: readonly string[]): string[] {
	return files.filter((file) => /\.feature(\.md)?$/i.test(file) && !file.endsWith('.feature'));
}
