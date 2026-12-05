// Self-test of the wrapper in test/support/step-wrapper.mts that test/support/step-scope.mts puts
// around Given, When and Then for every step file. It sits in test/support/, which pull requests do
// not change.
import { readFileSync } from 'node:fs';
import { DataTable, DocString, Given, gherkinStep } from 'quickpickle';
import { describe, expect, it, vi } from 'vitest';

import { defineHere as defineInOther } from './step-places/other/define.mts';
import { defineHere as defineInOwn } from './step-places/own/define.mts';
import {
	explainStepError,
	failWhenRefused,
	nestedCapturingGroup,
	ownDirectoryLift,
	priorityLimit,
	wrapStepDefinition,
} from './step-wrapper.mts';

const thisFile = 'test/support/step-wrapper.test.mts';
const lines = readFileSync(new URL(import.meta.url), 'utf8').split('\n');

// The file and line of the line in this file that ends with the comment // <marker>.
function placeOf(marker: string): string {
	return `${thisFile}:${lines.findIndex((line) => line.trimEnd().endsWith(`// ${marker}`)) + 1}`;
}

type StepFunction = (state: unknown, ...values: unknown[]) => unknown;

interface Definition {
	pattern: string | RegExp;
	f: StepFunction;
	priority: number | undefined;
}

// A wrapped Given that keeps what it is given instead of passing it to QuickPickle.
function recorder(ownDirectory = '') {
	const definitions: Definition[] = [];
	const define = wrapStepDefinition((pattern, f, priority) => {
		definitions.push({ pattern, f, priority });
	}, ownDirectory);
	return { define, definitions };
}

// The least state that gherkinStep of QuickPickle needs to run one step.
function scenarioState() {
	return {
		info: { tags: [] as string[], errors: [] as Error[] },
		config: { stepTimeout: 1000, softFailTags: [] as string[] },
		isComplete: false,
		tagsMatch: () => false,
	};
}

describe('nestedCapturingGroup', () => {
	it('finds a capturing group inside another', () => {
		expect(nestedCapturingGroup(/^area class (left at its default|set to (fylke|kommune))$/)).toEqual({
			outer: '(left at its default|set to (fylke|kommune))',
			inner: '(fylke|kommune)',
		});
	});

	it('finds one through a non-capturing group and in named groups', () => {
		expect(nestedCapturingGroup(/^(a(?:b|(c)))$/)).toEqual({ outer: '(a(?:b|(c)))', inner: '(c)' });
		expect(nestedCapturingGroup(/^(?<all>a(b))$/)).toEqual({ outer: '(?<all>a(b))', inner: '(b)' });
		expect(nestedCapturingGroup(/^(a(?<part>b))$/)).toEqual({ outer: '(a(?<part>b))', inner: '(?<part>b)' });
	});

	it('reads an escaped backslash before a parenthesis as the end of the escape', () => {
		expect(nestedCapturingGroup(/^(a\\(b))$/)).toEqual({ outer: '(a\\\\(b))', inner: '(b)' });
		expect(nestedCapturingGroup(/^(a)\\(b)$/)).toBeUndefined();
	});

	it('accepts groups side by side and groups that capture nothing around a group', () => {
		const patterns = [
			/^(a) and (b)$/,
			/^(?:a|(b))$/,
			/^(?=(a))a$/,
			/^(?!(a))b$/,
			/^(?<=(a))b$/,
			/^(?<!(a))b$/,
			new RegExp('^(?i:(a))$'),
			/^(a)|(b)$/,
		];
		for (const pattern of patterns) expect(nestedCapturingGroup(pattern), String(pattern)).toBeUndefined();
	});

	it('ignores parentheses that are escaped or inside a character class', () => {
		const patterns = [
			/^\((a)\)$/,
			/^(a\)b)$/,
			/^[(](a)[)]$/,
			/^[\]()](a)$/,
			/^[^)]*(a)$/,
			new RegExp('^[]](a)$'),
			new RegExp('^[[a-z]--[aeiou]](a)$', 'v'),
		];
		for (const pattern of patterns) expect(nestedCapturingGroup(pattern), String(pattern)).toBeUndefined();
	});
});

describe('the wrapper of Given, When and Then', () => {
	it('refuses a pattern with a capturing group inside another and names the line', () => {
		const { define, definitions } = recorder();
		const refused = () => define(/^area class (left at its default|set to (fylke|kommune))$/, () => {}); // nested
		expect(refused).toThrow(
			`${placeOf('nested')}: in the step pattern /^area class (left at its default|set to (fylke|kommune))$/, ` +
				'the capturing group (fylke|kommune) sits inside the capturing group ' +
				'(left at its default|set to (fylke|kommune)). A group inside another gives the step no value of its own. ' +
				'Make the outer group non-capturing with (?:...).',
		);
		expect(definitions).toHaveLength(0);
	});

	it('remembers a refusal that the step file catches, and fails every scenario after it', () => {
		const { define, definitions } = recorder();
		try {
			define(/^caught (left|set to (fylke|kommune))$/, () => {});
		} catch {
			// A step file that catches the error still leaves the refusal behind.
		}
		expect(definitions).toHaveLength(0);
		expect(() => failWhenRefused()).toThrow(
			'A step definition was refused while the step files were loaded, so every scenario of this ' +
				'project fails:',
		);
		expect(() => failWhenRefused()).toThrow('in the step pattern /^caught (left|set to (fylke|kommune))$/');
	});

	it('refuses a priority that is not between -priorityLimit and priorityLimit, so that the lift always wins', () => {
		expect(ownDirectoryLift).toBeGreaterThan(2 * priorityLimit);
		const { define, definitions } = recorder();
		for (const priority of [priorityLimit, -priorityLimit, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() => define(`priority ${priority}`, () => {}, priority), String(priority)).toThrow(
				`the step priority ${priority} is not between -${priorityLimit} and ${priorityLimit}`,
			);
		}
		define('priority 2', () => {}, 2);
		define('priority -999', () => {}, -(priorityLimit - 1));
		expect(definitions.map((definition) => definition.pattern)).toEqual(['priority 2', 'priority -999']);
		expect(() => failWhenRefused()).toThrow(`the step priority ${priorityLimit} is not between`);
	});

	it('fails every scenario when step files were loaded but no definition came through the wrapper', async () => {
		vi.resetModules();
		const fresh = await import('./step-wrapper.mts');
		expect(() => fresh.failWhenNotWrapped(0)).not.toThrow();
		expect(() => fresh.failWhenNotWrapped(3)).toThrow(
			'3 step files were loaded, but no step definition came through the wrapper',
		);
		fresh.wrapStepDefinition(() => {}, '')('a step', () => {});
		expect(() => fresh.failWhenNotWrapped(3)).not.toThrow();
	});

	it('passes a string pattern on as it is', () => {
		const { define, definitions } = recorder();
		define('area class (left) at its default', () => {});
		expect(definitions.map((definition) => definition.pattern)).toEqual(['area class (left) at its default']);
	});

	it('lifts the priority of a definition from the own directory only', () => {
		const own = recorder('test/');
		own.define(/^own$/, () => {});
		own.define(/^own with priority$/, () => {}, 2);
		expect(own.definitions.map((definition) => definition.priority)).toEqual([ownDirectoryLift, ownDirectoryLift + 2]);

		const other = recorder('test/acceptance/ROA-1/');
		other.define(/^other$/, () => {}, 2);
		expect(other.definitions.map((definition) => definition.priority)).toEqual([2]);
	});

	it('fails a step whose function takes more parameters than the step gives it', () => {
		const { define, definitions } = recorder();
		define(/^area class (fylke|kommune)$/, (_state: unknown, _setting: string, _areaClass: string) => {}); // too many
		const [{ f }] = definitions;
		expect(() => f({}, 'fylke', undefined)).toThrow(
			`${placeOf('too many')}: the step function takes 3 parameters, but the step gives it 2 values: ` +
				'the state, one for each top-level group or parameter of the pattern, and the data table or doc string ' +
				'when the step has one.',
		);
	});

	it('counts the data table or doc string only when the step has one', () => {
		const { define, definitions } = recorder();
		define('these values:', (_state: unknown, table: DataTable) => table);
		const [{ f }] = definitions;
		const table = new DataTable([['a', 'b']]);
		expect(f({}, table)).toBe(table);
		expect(() => f({}, undefined)).toThrow('takes 2 parameters, but the step gives it 1 value:');
	});

	it('counts a value of null or undefined from a group that did not match', () => {
		const { define, definitions } = recorder();
		define(/^colour(?: (red|blue))?$/, (_state: unknown, colour: string | null) => colour);
		const [{ f }] = definitions;
		expect(f({}, null, undefined)).toBeNull();
		expect(f({}, undefined, undefined)).toBeUndefined();
	});

	it('leaves out parameters with a default value and rest parameters', () => {
		const { define, definitions } = recorder();
		define(/^a (b)$/, (_state: unknown, value: string, extra = 'x') => `${value}${extra}`);
		define(/^c$/, (...values: unknown[]) => values.length);
		const [first, second] = definitions;
		expect(first?.f({}, 'b', undefined)).toBe('bx');
		expect(second?.f({}, undefined)).toBe(2);
	});

	it('passes this, the arguments and the result through', () => {
		const { define, definitions } = recorder();
		define(/^a (b)$/, function (this: unknown, state: unknown, value: string) {
			return [this, state, value];
		});
		const [{ f }] = definitions;
		const holder = { f };
		expect(holder.f('state', 'b', undefined)).toEqual([holder, 'state', 'b']);
	});
});

describe('QuickPickle calls a wrapped step function', () => {
	const define = wrapStepDefinition(Given, '');

	it('with the state, one value per top-level group and the data, undefined when the step has none', async () => {
		const calls: unknown[][] = [];
		define(/^QuickPickle passes (red|blue)(?: and (green))?$/, (...values: unknown[]) => calls.push(values));
		define(/^QuickPickle passes a label(?: (.*))?$/, (...values: unknown[]) => calls.push(values));
		const state = scenarioState();

		await gherkinStep('Context', 'QuickPickle passes red', state, 1, 1);
		await gherkinStep('Context', 'QuickPickle passes red and green', state, 2, 2);
		await gherkinStep('Context', 'QuickPickle passes a label', state, 3, 3);
		await gherkinStep('Context', 'QuickPickle passes blue', state, 4, 4, undefined, [['a', 'b']]);
		await gherkinStep('Context', 'QuickPickle passes blue', state, 5, 5, undefined, { content: 'text', mediaType: null });

		expect(calls[0]).toStrictEqual([state, 'red', null, undefined]);
		expect(calls[1]).toStrictEqual([state, 'red', 'green', undefined]);
		expect(calls[2]).toStrictEqual([state, undefined, undefined]);
		expect(calls[3]?.[3]).toBeInstanceOf(DataTable);
		expect(calls[4]?.[3]).toBeInstanceOf(DocString);
	});

	it('and the step fails when the function takes more parameters than the step gives it', async () => {
		define(/^QuickPickle checks (red|blue)$/, (_state: unknown, _colour: string, _table: DataTable) => {}); // at the call
		await expect(gherkinStep('Context', 'QuickPickle checks red', scenarioState(), 12, 1)).rejects.toThrow(
			`QuickPickle checks red (#12)\n${placeOf('at the call')}: the step function takes 3 parameters, ` +
				'but the step gives it 2 values:',
		);
		await expect(
			gherkinStep('Context', 'QuickPickle checks blue', scenarioState(), 13, 2, undefined, [['a']]),
		).resolves.toBeUndefined();
	});
});

describe('definitions in and outside the own directory', () => {
	const own = 'test/support/step-places/own/';
	const other = 'test/support/step-places/other/';

	it('runs the definition from the own directory whatever the priorities', async () => {
		const define = wrapStepDefinition(Given, own);
		const ran: string[] = [];
		defineInOther(define, 'own picks', () => ran.push('other'), priorityLimit - 1);
		defineInOwn(define, 'own picks', () => ran.push('own'), -(priorityLimit - 1));
		await gherkinStep('Context', 'own picks', scenarioState(), 1, 1);
		expect(ran).toEqual(['own']);
	});

	it('runs the definition of the higher declared priority outside the own directory', async () => {
		const define = wrapStepDefinition(Given, own);
		const ran: string[] = [];
		define('priority picks', () => ran.push('this file'));
		defineInOther(define, /^priority (picks)$/, () => ran.push('other'), 1);
		await gherkinStep('Context', 'priority picks', scenarioState(), 1, 1);
		expect(ran).toEqual(['other']);
	});

	it('leaves two definitions of equal priority outside the own directory ambiguous, and names both', async () => {
		const define = wrapStepDefinition(Given, own);
		define(/^two places define (this)$/, () => {}); // this file
		defineInOther(define, /^two places define (.+)$/, () => {});
		let message = '';
		await gherkinStep('Context', 'two places define this', scenarioState(), 7, 1).catch((error: Error) => {
			message = error.message;
		});
		expect(message).toContain("Ambiguous step: 'two places define this'");
		expect(explainStepError(message, own)).toBe(
			"two places define this (#7)\nAmbiguous step: 'two places define this'\n" +
				'These definitions match it with the same priority, 0:\n' +
				` - ${placeOf('this file')} /^two places define (this)$/\n` +
				` - ${other}define.mts:6 /^two places define (.+)$/\n` +
				`Neither ${own} nor a higher priority sets one of them apart. Define the text once in ${own}.`,
		);
	});

	it('says where the step definitions come from when none matches a step', async () => {
		let message = '';
		await gherkinStep('Context', 'no file defines this step', scenarioState(), 9, 1).catch((error: Error) => {
			message = error.message;
		});
		expect(message).toContain('Undefined. Implement with the following snippet:');
		const explained = explainStepError(message, own);
		expect(explained).toContain(
			'no file defines this step (#9)\nUndefined. No step definition that the tests of ' +
				`${own} load matches this step. They load the step files of features/steps/, of the directories ` +
				`listed in test/support/feature-projects.mts and of ${own}, and of no other directory. ` +
				`The test author defines the step in ${own}, for example:\nGiven('no file defines this step',`,
		);
		expect(explainStepError(message, '')).toContain(
			'Undefined. No step definition that the scenarios of this project load matches this step. They load ' +
				'the step files of features/steps/ and of the directories listed in test/support/feature-projects.mts, ' +
				'and of no other directory. A definition to start from:\nGiven(',
		);
	});

	it('leaves other messages as they are', () => {
		expect(explainStepError('a (#1)\nexpected 1 to be 2', '')).toBe('a (#1)\nexpected 1 to be 2');
	});
});
