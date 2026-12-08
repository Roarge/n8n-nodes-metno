// Test support for the ROA-81 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. The trigger runs through the session of ROA-79, whose fake poll
// context keeps the static data for the whole session. This file adds the answers ROA-81 describes
// and the check of scenario 1. Nothing here reaches the network.

import { expect } from 'vitest';
import { describedAnswer, emptyAnswer, newIds, type Answer } from '../ROA-34/harness.mts';
import { expectEmittedCount, sortedIds, type Run } from '../ROA-79/harness.mts';

export {
	described,
	expectIfModifiedSince,
	expectNothing,
	expectRequestCount,
	TriggerSession,
	type Run,
} from '../ROA-79/harness.mts';

export const noFilterFile = 'test/fixtures/metalerts/ma-current-nofilter.json';
export const noFilterImsFile = 'test/fixtures/metalerts/ma-current-nofilter-ims.json';
export const jsonType = 'application/json;charset=UTF-8';

/**
 * Header names and values from text such as Date "Thu, ..." and Expires "Thu, ...", with the
 * pairs separated by a comma or by and.
 */
export function headerPairs(text: string): Array<[string, string]> {
	const pairs: Array<[string, string]> = [];
	const pattern = /([A-Za-z-]+) "([^"]*)"(?:, | and |$)/y;
	let match: RegExpExecArray | null;
	while (pattern.lastIndex < text.length && (match = pattern.exec(text)) !== null) {
		pairs.push([match[1] as string, match[2] as string]);
	}
	expect(pattern.lastIndex, `the whole of ${text} is read as headers and values`).toBe(text.length);
	expect(pairs.length, `headers in ${text}`).toBeGreaterThan(0);
	return pairs;
}

/** A described answer with an empty body and only the headers given, names in lower case. */
export function emptyWith(status: number, headers: Array<[string, string]>): Answer {
	const lower: Record<string, string> = {};
	for (const [name, value] of headers) {
		lower[name.toLowerCase()] = value;
	}
	return emptyAnswer(status, lower);
}

/**
 * A described answer whose body is the text given, uncompressed, with only content-type,
 * content-length and the headers given, names in lower case.
 */
export function describedText(
	status: number,
	contentType: string,
	headers: Array<[string, string]>,
	text: string,
): Answer {
	const extra: Record<string, string> = { 'content-type': contentType };
	for (const [name, value] of headers) {
		extra[name.toLowerCase()] = value;
	}
	return describedAnswer(status, text, extra);
}

/**
 * Emits exactly count items, and their ids, as a set, are the ids of the first file that the
 * second file does not hold.
 */
export function expectItemsInAndNotIn(run: Run, count: number, inFile: string, notInFile: string): void {
	const expected = newIds(inFile, notInFile);
	expect(expected.length, `ids of ${inFile} not in ${notInFile}`).toBe(count);
	const found = expectEmittedCount(run, count);
	expect([...new Set(sortedIds(found))], 'the ids of the emitted items').toStrictEqual(expected);
}
