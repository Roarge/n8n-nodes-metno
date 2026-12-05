// Test support only. The wrapper that test/support/step-scope.mts puts around Given, When and Then
// of quickpickle, so that it applies to every step file. For each definition it
//
// - refuses a pattern given as a regular expression in which a capturing group sits inside
//   another, with an error that names the step file and line. The refusal is also kept, and
//   failWhenRefused, which step-scope.mts runs before every scenario, fails each scenario of the
//   project while one is kept, so a step file that catches the error does not hide it,
// - fails the step, when it runs, if the step function takes more parameters than the step gives
//   it, with an error that names the step file and line and both numbers,
// - refuses a priority, the third argument, that is not between -priorityLimit and priorityLimit,
//   in the same way as the pattern above,
// - adds ownDirectoryLift to the priority of a definition written in the own directory of the
//   test project (see step-scope.mts). As the lift is more than twice priorityLimit, a definition
//   in the own directory wins over every definition of the same text elsewhere.
//
// It also counts the definitions it is given. failWhenNotWrapped, which step-scope.mts runs before
// every scenario, fails it when step files were loaded and none of their definitions came through
// the wrapper, as then the checks above do not run.
//
// QuickPickle 1.11.2 matches a step through @cucumber/cucumber-expressions and calls the step
// function with the state, then one value for each top-level capturing group of a regular
// expression or each parameter of a Cucumber expression, then the data table or doc string, which
// is undefined when the step has none. A group inside another gives no value of its own, and the
// value of the outer group is taken from the groups inside it. A group that did not match gives
// null, or undefined when the group is exactly (.*) or ([^\s]+). Function.length leaves out
// parameters with a default value and rest parameters, so the second check only counts the
// parameters a step function cannot do without.

import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Given } from 'quickpickle';

type Define = typeof Given;
type StepFunction = Parameters<Define>[1];

/** Added to the priority of a definition written in the own directory. */
export const ownDirectoryLift = 1_000_000;

/** A priority given to a definition lies strictly between -priorityLimit and priorityLimit. */
export const priorityLimit = 1000;

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const wrapperFiles = new Set(['test/support/step-scope.mts', 'test/support/step-wrapper.mts']);

interface Place {
	/** Relative to the top folder of the repository, with forward slashes. */
	file: string;
	line: number;
}

// The file and line of a call stack line such as "at name (/path/file.mts:12:3)" or
// "at file:///path/file.mts:12:3", or undefined for a line that names no file.
function placeOf(frame: string): Place | undefined {
	const match = /^\s*at (?:.*\()?(.+?):(\d+):\d+\)?$/.exec(frame);
	if (match === null) return undefined;
	const [, location = '', line = '0'] = match;
	const file = location.startsWith('file:') ? fileURLToPath(location) : location;
	return { file: relative(repositoryRoot, file).replaceAll('\\', '/'), line: Number(line) };
}

// The first place on the call stack outside the wrapper, which is where Given, When or Then was
// called.
function callingPlace(): Place {
	const places = (new Error().stack ?? '').split('\n').map(placeOf);
	return places.find((place) => place !== undefined && !wrapperFiles.has(place.file)) ?? { file: '', line: 0 };
}

interface GroupSpan {
	start: number;
	end: number;
	capturing: boolean;
	/** The nearest capturing group that holds this one. */
	capturingParent: GroupSpan | undefined;
}

/**
 * The first capturing group of the pattern that sits inside another capturing group, with that
 * other group, as source text. Undefined when there is none. Escaped characters and character
 * classes hold no group, and (?:...), lookahead, lookbehind and modifier groups capture nothing.
 * A named group (?<name>...) captures.
 */
export function nestedCapturingGroup(pattern: RegExp): { outer: string; inner: string } | undefined {
	const source = pattern.source;
	// With the v flag a character class can hold another.
	const classesNest = pattern.flags.includes('v');
	const groups: GroupSpan[] = [];
	const open: GroupSpan[] = [];
	let classDepth = 0;
	for (let i = 0; i < source.length; i++) {
		const c = source[i];
		if (c === '\\') {
			i++;
		} else if (classDepth > 0) {
			if (c === ']') classDepth--;
			else if (c === '[' && classesNest) classDepth++;
		} else if (c === '[') {
			classDepth = 1;
		} else if (c === '(') {
			const capturing =
				source[i + 1] !== '?' || (source[i + 2] === '<' && source[i + 3] !== '=' && source[i + 3] !== '!');
			const parent = open.at(-1);
			const group: GroupSpan = {
				start: i,
				end: source.length - 1,
				capturing,
				capturingParent: parent?.capturing ? parent : parent?.capturingParent,
			};
			groups.push(group);
			open.push(group);
		} else if (c === ')') {
			const group = open.pop();
			if (group !== undefined) group.end = i;
		}
	}
	const inner = groups.find((group) => group.capturing && group.capturingParent !== undefined);
	const outer = inner?.capturingParent;
	if (inner === undefined || outer === undefined) return undefined;
	return { outer: source.slice(outer.start, outer.end + 1), inner: source.slice(inner.start, inner.end + 1) };
}

function counted(n: number, word: string): string {
	return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// The step function, with a check that runs first each time QuickPickle calls it.
function checkedStepFunction(f: StepFunction, place: string): StepFunction {
	const declared = f.length;
	return function (this: unknown, ...args: unknown[]): unknown {
		// The last argument is the data table or doc string, undefined when the step has none.
		const given = args.length - (args.at(-1) === undefined ? 1 : 0);
		if (declared > given) {
			throw new Error(
				`${place}: the step function takes ${counted(declared, 'parameter')}, but the step gives it ` +
					`${counted(given, 'value')}: the state, one for each top-level group or parameter of the ` +
					'pattern, and the data table or doc string when the step has one.',
			);
		}
		return Reflect.apply(f, this, args);
	};
}

// The refusals so far, kept for failWhenRefused, and the number of definitions the wrapper was given.
const refusals: string[] = [];
let wrapped = 0;

/**
 * Throws when <stepFileCount> step files were loaded but no step definition came through the
 * wrapper, for example because the mock of quickpickle in step-scope.mts no longer reaches them.
 */
export function failWhenNotWrapped(stepFileCount: number): void {
	if (stepFileCount > 0 && wrapped === 0) {
		throw new Error(
			`${stepFileCount} step files were loaded, but no step definition came through the wrapper of ` +
				'test/support/step-wrapper.mts, so its checks do not run. The mock of quickpickle in ' +
				'test/support/step-scope.mts does not reach the step files.',
		);
	}
}

/** Throws when a step definition has been refused, even if the step file caught the error. */
export function failWhenRefused(): void {
	if (refusals.length > 0) {
		throw new Error(
			'A step definition was refused while the step files were loaded, so every scenario of this ' +
				`project fails:\n${refusals.join('\n')}`,
		);
	}
}

/** Given, When or Then of quickpickle, with the checks above and the priority of the own directory. */
export function wrapStepDefinition(define: Define, ownDirectory: string): Define {
	const refuse = (refusal: string): never => {
		refusals.push(refusal);
		throw new Error(refusal);
	};
	return (pattern, f, priority = 0) => {
		wrapped++;
		const { file, line } = callingPlace();
		const place = `${file}:${line}`;
		if (typeof pattern !== 'string') {
			const nested = nestedCapturingGroup(pattern);
			if (nested !== undefined) {
				refuse(
					`${place}: in the step pattern ${String(pattern)}, the capturing group ${nested.inner} sits ` +
						`inside the capturing group ${nested.outer}. A group inside another gives the step no value ` +
						'of its own. Make the outer group non-capturing with (?:...).',
				);
			}
		}
		if (!(Math.abs(priority) < priorityLimit)) {
			refuse(`${place}: the step priority ${priority} is not between -${priorityLimit} and ${priorityLimit}.`);
		}
		const own = ownDirectory !== '' && file.startsWith(ownDirectory);
		define(pattern, checkedStepFunction(f, place), own ? priority + ownDirectoryLift : priority);
	};
}
