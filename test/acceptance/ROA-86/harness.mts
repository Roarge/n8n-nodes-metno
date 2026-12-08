// Test support for the ROA-86 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. The trigger runs through the session of test/acceptance/ROA-80,
// which calls its poll method as a poll or as a manual run with static data that lasts for the
// whole session. This file adds the answers of the issue's table and the checks of this issue.

import { expect } from 'vitest';
import { emptyAnswer, isObject, type Answer, type Item } from '../ROA-34/harness.mts';
import { type Run } from '../ROA-80/harness.mts';

export {
	exampleEnFile,
	expectIfModifiedSince,
	expectNewItems,
	expectRaised,
	expectRequestCount,
	feedLastModified,
	firstExampleId,
	noFilterFile,
	noFilterImsFile,
	TriggerSession,
	unrecognisedPath,
	type Run,
} from '../ROA-80/harness.mts';
export { recordedAnswer } from '../ROA-34/harness.mts';

// The described answers of the issue's table: an empty body, content-length 0 and the headers named.

export const describedAnswers = {
	'a 204': () => emptyAnswer(204, { 'content-length': '0' }),
	'a 204 with an HTML type': () =>
		emptyAnswer(204, { 'content-type': 'text/html; charset=utf-8', 'content-length': '0' }),
	'an empty 200': () => emptyAnswer(200, { 'content-type': 'application/json', 'content-length': '0' }),
} satisfies Record<string, () => Answer>;

export type DescribedName = keyof typeof describedAnswers;

export function described(name: string): Answer {
	expect(Object.keys(describedAnswers), `${name} is an answer of the issue's table`).toContain(name);
	return describedAnswers[name as DescribedName]();
}

// Checks

function describeFailure(failure: unknown): string {
	return failure instanceof Error ? `${failure.constructor.name}: ${failure.message}` : String(failure);
}

/** The run threw nothing. */
export function expectRaisedNothing(run: Run): void {
	if (run.failure !== undefined) {
		expect.fail(`the run stopped with an error: ${describeFailure(run.failure)}`);
	}
}

/** The items of every output, when the run resolved to a list of outputs. */
function itemsOf(output: unknown): Item[] {
	expect(Array.isArray(output), 'the run resolved to null or a list of outputs').toBe(true);
	const found: Item[] = [];
	for (const one of output as unknown[]) {
		expect(Array.isArray(one), 'an output of the run is a list of items').toBe(true);
		found.push(...(one as Item[]));
	}
	return found;
}

/**
 * The run gave no item: it threw, and so resolved to nothing, or it resolved to null or to a list
 * of outputs that holds no item.
 */
export function expectNoItem(run: Run): void {
	if (run.failure !== undefined) {
		expect(run.output, 'what the run resolved to').toBeUndefined();
		return;
	}
	if (run.output === null) {
		return;
	}
	expect(itemsOf(run.output).length, 'items given by the run').toBe(0);
}

/** A manual run returned count items in all, the first with the id given and sample as given. */
export function expectSampleItem(run: Run, count: number, id: string, sample: boolean): void {
	expect(run.mode, 'the run is a manual run').toBe('manual');
	expectRaisedNothing(run);
	const found = itemsOf(run.output);
	expect(found.length, 'items returned').toBe(count);
	const first = found[0] as Item;
	expect(isObject(first?.json), 'the json of the item is an object').toBe(true);
	expect(first.json.id, 'the id of the item').toBe(id);
	expect(first.json.sample, 'the sample field of the item').toBe(sample);
}
