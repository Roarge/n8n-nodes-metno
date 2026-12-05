// Command-line entry of the import check in node-imports.mts, for .github/scripts/node-imports.sh.
//
// Usage: node test/support/node-imports-cli.mts <folder>
//
// <folder> holds a package.json and the folders nodes/ and credentials/, written there as data.
// Prints one line for each problem, as file:line: name: problem, and exits with 0 when there is
// none, 1 when there are problems, and 2 when the check cannot run, for example when package.json
// is missing or is not valid JSON. Every line printed has its control characters escaped, as text
// from the files read can appear in it. Node runs this file and node-imports.mts with their types
// stripped, so both use only syntax that stripping removes.
import { checkTree, formatProblem, printable } from './node-imports.mts';

const folders = process.argv.slice(2);
if (folders.length !== 1) {
	console.error('Usage: node test/support/node-imports-cli.mts <folder>');
	process.exit(2);
}

try {
	const { problems } = checkTree(folders[0] ?? '');
	for (const problem of problems) console.log(formatProblem(problem));
	process.exitCode = problems.length > 0 ? 1 : 0;
} catch (error) {
	console.error(printable(`The import check could not run: ${error instanceof Error ? error.message : String(error)}`));
	process.exitCode = 2;
}
