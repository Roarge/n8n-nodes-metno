// Test support only. What vitest.config.mts needs to set up the projects that run feature files.
//
// A project of a directory test/acceptance/<issue-key>/ runs a step with the definition written in
// that directory, whatever the priorities. A step that the directory does not define itself runs
// with the definition of the highest declared priority among all other step files. Where several
// share that priority, the place that comes first in the order of stepPlaces wins:
//
// - features/steps/, which holds the steps of the older scenarios and which pull requests do not
//   change,
// - the issue directories that were on the default branch when this order was set, in the order in
//   which they reached it (arrivalOrder),
// - every other issue directory, by issue number.
//
// A directory whose feature files use a step it does not define was written against the
// definitions on the default branch at that time. A directory that arrives later comes later in
// this order, so its definition of the same text does not take the step over. The issue number is
// not used for the directories already there, because an issue with a lower number can reach the
// default branch later: ROA-14 defines two step texts that ROA-23 and ROA-29 use from ROA-18.
// test/support/step-wrapper.mts turns the order into a share of the priority, below 1, which
// decides between equal declared priorities and never between different ones.

/** The issue directories that were on the default branch when this order was set, in the order in which they reached it. */
export const arrivalOrder: readonly string[] = [
	'ROA-9',
	'ROA-17',
	'ROA-6',
	'ROA-8',
	'ROA-10',
	'ROA-7',
	'ROA-11',
	'ROA-12',
	'ROA-18',
	'ROA-21',
	'ROA-13',
	'ROA-24',
	'ROA-19',
	'ROA-23',
	'ROA-29',
	'ROA-31',
	'ROA-67',
	'ROA-22',
];

// The issue key of a path in test/acceptance/<issue-key>/, with its number.
const issueDirectory = /^test\/acceptance\/([A-Z]+-(\d+))\//;

/**
 * The places that step files are loaded from, as path prefixes relative to the top folder of the
 * repository, in the order that decides between definitions of equal priority. A step file in none
 * of them, such as one directly in test/acceptance/, comes after all of them.
 */
export function stepPlaces(stepFiles: readonly string[]): string[] {
	const later = new Map<string, number>();
	for (const file of stepFiles) {
		const match = issueDirectory.exec(file.replaceAll('\\', '/'));
		if (match !== null && !arrivalOrder.includes(match[1] as string)) later.set(match[1] as string, Number(match[2]));
	}
	const laterKeys = [...later.keys()].sort((a, b) => (later.get(a) as number) - (later.get(b) as number) || (a < b ? -1 : 1));
	return ['features/steps/', ...[...arrivalOrder, ...laterKeys].map((key) => `test/acceptance/${key}/`)];
}

/**
 * Feature files are written as *.feature. A file named *.feature.md, or *.feature in another letter
 * case, would match no project and never run.
 */
export function unrunFeatureFiles(files: readonly string[]): string[] {
	return files.filter((file) => /\.feature(\.md)?$/i.test(file) && !file.endsWith('.feature'));
}
