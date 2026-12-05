// Self-test of the wrapper in test/support/step-wrapper.mts that test/support/step-scope.mts puts
// around Given, When and Then for every step file. It sits in test/support/, which pull requests do
// not change.
import { readFileSync } from 'node:fs';
import { DataTable, DocString, Given, gherkinStep } from 'quickpickle';
import { describe, expect, it, vi } from 'vitest';

import { defineHere as defineEarlier } from './step-places/earlier/define.mts';
import { defineHere as defineLater } from './step-places/later/define.mts';
import {
	explainAmbiguity,
	failWhenRefused,
	nestedCapturingGroup,
	ownDirectoryLift,
	placeShare,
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

	it('refuses a priority that is not a whole number between -priorityLimit and priorityLimit', () => {
		expect(ownDirectoryLift).toBeGreaterThan(2 * priorityLimit);
		const { define, definitions } = recorder();
		for (const priority of [priorityLimit, -priorityLimit, 0.5, -1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() => define(`priority ${priority}`, () => {}, priority), String(priority)).toThrow(
				`the step priority ${priority} is not a whole number between -${priorityLimit} and ${priorityLimit}`,
			);
		}
		define('priority 2', () => {}, 2);
		define('priority -999', () => {}, -(priorityLimit - 1));
		expect(definitions.map((definition) => definition.pattern)).toEqual(['priority 2', 'priority -999']);
		expect(() => failWhenRefused()).toThrow(`the step priority ${priorityLimit} is not a whole number between`);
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

describe('the order of places', () => {
	const earlier = 'test/support/step-places/earlier/';
	const later = 'test/support/step-places/later/';
	const places = [earlier, later];

	it('gives each place a share below 1 that falls with its position, and 0 to a file in no place', () => {
		const shares = [
			placeShare(`${earlier}define.mts`, places),
			placeShare(`${later}define.mts`, places),
			placeShare('test/support/other.mts', places),
		];
		expect(shares).toEqual([2 / 3, 1 / 3, 0]);
		expect(placeShare('test/acceptance/ROA-1/a.steps.mts', ['test/acceptance/ROA-10/'])).toBe(0);
	});

	it('runs the definition from the earlier place when two places define a step with equal priority', async () => {
		const define = wrapStepDefinition(Given, '', places);
		const ran: string[] = [];
		defineLater(define, /^order picks (one|two)$/, () => ran.push('later, same pattern'));
		defineEarlier(define, /^order picks (one|two)$/, () => ran.push('earlier, same pattern'));
		defineLater(define, 'order picks three', () => ran.push('later, other pattern'));
		defineEarlier(define, /^order picks (three)$/, () => ran.push('earlier, other pattern'));
		await gherkinStep('Context', 'order picks one', scenarioState(), 1, 1);
		await gherkinStep('Context', 'order picks three', scenarioState(), 2, 2);
		expect(ran).toEqual(['earlier, same pattern', 'earlier, other pattern']);
	});

	it('keeps a higher declared priority before the order of places', async () => {
		const define = wrapStepDefinition(Given, '', places);
		const ran: string[] = [];
		defineEarlier(define, 'priority picks', () => ran.push('earlier'));
		defineLater(define, 'priority picks', () => ran.push('later'), 1);
		defineEarlier(define, 'priority -1 loses', () => ran.push('earlier'), -1);
		defineLater(define, 'priority -1 loses', () => ran.push('later'));
		await gherkinStep('Context', 'priority picks', scenarioState(), 1, 1);
		await gherkinStep('Context', 'priority -1 loses', scenarioState(), 2, 2);
		expect(ran).toEqual(['later', 'later']);
	});

	it('runs the definition from the own directory whatever the priorities', async () => {
		const define = wrapStepDefinition(Given, later, places);
		const ran: string[] = [];
		defineEarlier(define, 'own picks', () => ran.push('earlier'), priorityLimit - 1);
		defineLater(define, 'own picks', () => ran.push('own'), -(priorityLimit - 1));
		await gherkinStep('Context', 'own picks', scenarioState(), 1, 1);
		expect(ran).toEqual(['own']);
	});

	it('leaves two definitions of one place ambiguous, and the explanation names both', async () => {
		const define = wrapStepDefinition(Given, '', places);
		defineLater(define, 'one place defines this', () => {});
		defineEarlier(define, /^one place defines (this)$/, () => {});
		defineEarlier(define, /^one place defines (.+)$/, () => {});
		let message = '';
		await gherkinStep('Context', 'one place defines this', scenarioState(), 7, 1).catch((error: Error) => {
			message = error.message;
		});
		expect(message).toContain("Ambiguous step: 'one place defines this'");
		expect(explainAmbiguity(message)).toBe(
			"one place defines this (#7)\nAmbiguous step: 'one place defines this'\n" +
				'These definitions match it with the same priority, 0:\n' +
				` - ${earlier}define.mts:6 /^one place defines (this)$/\n` +
				` - ${earlier}define.mts:6 /^one place defines (.+)$/\n` +
				'They are in the same directory, or in no directory of the order in test/support/feature-projects.mts, ' +
				'so neither the own directory nor that order chooses between them. Keep one definition of the text there.',
		);
	});

	it('leaves other messages as they are', () => {
		expect(explainAmbiguity('a (#1)\nexpected 1 to be 2')).toBe('a (#1)\nexpected 1 to be 2');
	});
});
