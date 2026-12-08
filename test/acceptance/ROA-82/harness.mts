// Test support for the ROA-82 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. The described answers of white space, the rows of the scenarios, and
// the checks on the node's requests. The node runs through test/acceptance/ROA-78/harness.mts and
// the trigger through test/acceptance/ROA-80/harness.mts. Nothing here reaches the network.

import { expect } from 'vitest';
import { headerValues, isObject, type Answer } from '../ROA-34/harness.mts';
import type { RunResult } from '../ROA-78/harness.mts';

export const lastModified = 'Thu, 03 Dec 2026 21:34:00 GMT';

const whiteSpaceBodies = {
	'a single space': ' ',
	'a single line feed': '\n',
} satisfies Record<string, string>;

export type WhiteSpaceName = keyof typeof whiteSpaceBodies;

export const whiteSpaceNames = Object.keys(whiteSpaceBodies) as WhiteSpaceName[];

/**
 * An answer of the issue's table: status 200, only content-type, last-modified and
 * content-length, and the one byte of white space, uncompressed.
 */
export function whiteSpaceAnswer(name: string): Answer {
	expect(whiteSpaceNames as string[], `${name} is an answer of the issue's table`).toContain(name);
	const text = whiteSpaceBodies[name as WhiteSpaceName];
	const body = Buffer.from(text, 'utf8');
	expect(body.length, `the body of ${name} is one byte`).toBe(1);
	return {
		statusCode: 200,
		headers: {
			'content-type': 'application/json;charset=UTF-8',
			'last-modified': lastModified,
			'content-length': String(body.length),
		},
		body,
		text,
	};
}

/** The node's settings: Forecast Get in Bergen, as the issue gives them. */
export const forecast = { resource: 'Forecast', operation: 'Get' } as const;

export const bergenRecording = 'test/fixtures/locationforecast/lf-compact-bergen.json';
export const bergenCount = 83;

/** The rows of criterion 1. */
export const outputRows: Array<{ output: string; answer: WhiteSpaceName }> = [
	{ output: 'Simplified', answer: 'a single space' },
	{ output: 'Simplified', answer: 'a single line feed' },
	{ output: 'Raw', answer: 'a single space' },
	{ output: 'Raw', answer: 'a single line feed' },
	{ output: 'Selected Fields', answer: 'a single space' },
	{ output: 'Selected Fields', answer: 'a single line feed' },
];

/** The rows of criterion 2. */
export const continueRows: Array<{ output: string; answer: WhiteSpaceName }> = [
	{ output: 'Simplified', answer: 'a single space' },
	{ output: 'Simplified', answer: 'a single line feed' },
	{ output: 'Raw', answer: 'a single space' },
];

/** The node sent exactly one request, with no If-Modified-Since header. */
export function expectNodeRequestWithoutIms(result: RunResult, label: string): void {
	expect(result.sent.length, `${label}: requests sent`).toBe(1);
	const options = result.sent[0];
	const values = isObject(options) ? headerValues(options, 'If-Modified-Since') : [];
	expect(values, `${label}: If-Modified-Since headers of the request`).toStrictEqual([]);
}
