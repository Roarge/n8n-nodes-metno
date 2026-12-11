// Runs the MET Norway Weather node for the scenarios of ROA-106, with Output Simplified, a usable
// credential and MET's answers served by the test. Used by null.steps.mts and
// before-change.test.mts. See README.md in this directory. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { expect } from 'vitest';
import { repoFile } from '../ROA-11/package-loader.mts';
import {
	comparable,
	inputError,
	outputItems,
	pairedIndex,
	parseInput,
	runNode,
	splitUrl,
	type Answer,
	type Item,
	type RunResult,
	type Setting,
} from '../ROA-71/harness.mts';

export { comparable, inputError, outputItems, pairedIndex, runNode, splitUrl };
export type { Answer, Item, RunResult, Setting };

const metOrigin = 'https://api.met.no/weatherapi';

/** How many copies of an answer stand ready when MET answers any or each request with a file. */
const readyAnswers = 5;

// Rows of the scenarios, as the issue gives them.

export interface DefaultRow {
	resource: string;
	operation: string;
	parameter: string;
	settings: string;
	answer: string;
	path: string;
	query: string;
}

export const defaultRows: DefaultRow[] = [
	{
		resource: 'Weather Alert',
		operation: 'Get Examples',
		parameter: 'Language',
		settings: '',
		answer: 'test/fixtures/metalerts/ma-example-en.json',
		path: '/metalerts/2.0/example.json',
		query: 'lang=en',
	},
	{
		resource: 'Air Quality',
		operation: 'Get',
		parameter: 'Variable',
		settings:
			', Location Type "Coordinates", Latitude 60.3913, Longitude 5.3221 and Area Class "Basic Statistical Unit"',
		answer: 'test/fixtures/airqualityforecast/aq-point-bergen.json',
		path: '/airqualityforecast/0.1/',
		query: 'lat=60.3913, lon=5.3221 and areaclass=grunnkrets',
	},
];

export interface RequiredRow {
	resource: string;
	operation: string;
	parameter: string;
	settings: string;
	answer: string;
}

export const requiredRows: RequiredRow[] = [
	{
		resource: 'Weather Alert',
		operation: 'Get',
		parameter: 'Alert ID or URL',
		settings: '',
		answer: 'test/fixtures/metalerts/ma-cap-first-alert.xml',
	},
	{
		resource: 'Tide',
		operation: 'Get',
		parameter: 'Harbour',
		settings: '',
		answer: 'test/fixtures/tidalwater/tw-harbor-oslo.txt',
	},
	{
		resource: 'Air Quality',
		operation: 'Get',
		parameter: 'Station',
		settings: ' and Location Type "Station"',
		answer: 'test/fixtures/airqualityforecast/aq-point-bergen.json',
	},
];

export const tideFile = 'test/fixtures/tidalwater/tw-harbor-oslo.txt';

// Settings

/**
 * The settings written after the parameter in a step, such as `, Location Type "Station"` or
 * `and Location Type "Station"`, as the step reads once Gherkin has trimmed the table cell. An
 * empty text gives no settings.
 */
export function parseSettings(text: string): Setting[] {
	const rest = text.replace(/^\s*(?:,|and\b)\s*/, '').trim();
	return rest === '' ? [] : parseInput(rest);
}

/**
 * One input item: the settings of the row, then the parameter set to an expression that resolves
 * to null. The parameter comes last so that it is shown for the values set before it.
 */
export function nullItem(parameter: string, settings: string): Setting[] {
	return [...parseSettings(settings), [parameter, null]];
}

/** The same input item with the parameter left empty: the settings of the row only. */
export function emptyItem(settings: string): Setting[] {
	return parseSettings(settings);
}

/** A query as the issue writes it, such as `lat=60.3913, lon=5.3221 and areaclass=grunnkrets`, sorted. */
export function parseQuery(text: string): string[] {
	return text
		.split(/, | and /)
		.map((pair) => pair.trim())
		.filter((pair) => pair !== '')
		.sort();
}

// Answers

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function metaOf(file: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(file.replace(/\.[a-z]+$/, '.meta.json')), 'utf8')) as FixtureMeta;
}

/**
 * A recorded answer: the body of the file with the status and headers of its .meta.json. The body
 * is gzip-compressed where the recorded content-encoding says so, and content-length is its size.
 */
export function recordedAnswer(file: string): Answer {
	const meta = metaOf(file);
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

/** The same recorded answer for every request, as many as could be sent. */
export function everyRequest(file: string): Answer[] {
	return Array.from({ length: readyAnswers }, () => recordedAnswer(file));
}

/** The URL the recording answered: MET's origin and /weatherapi, then the recorded request path. */
export function recordedUrl(file: string): string {
	return metOrigin + metaOf(file).request.path;
}

/** Expects the URL to be the recorded request of the file, with its query in any order. */
export function expectRecordedRequest(url: string | undefined, file: string, label: string): void {
	expect(url, `${label}: a request`).toBeDefined();
	expect(splitUrl(url as string), `${label}: the request`).toStrictEqual(splitUrl(recordedUrl(file)));
}

/** Expects the URL to have the path under MET's origin and /weatherapi and exactly the query given. */
export function expectRequest(url: string | undefined, path: string, query: string, label: string): void {
	expect(url, `${label}: a request`).toBeDefined();
	const sent = splitUrl(url as string);
	expect(sent.path, `${label}: the request path`).toBe(metOrigin + path);
	expect(sent.query, `${label}: the query`).toStrictEqual(parseQuery(query));
}

// Reference runs

/**
 * The simplified items of a recording for one input item: what the node gives when it runs that
 * item alone, with Continue On Fail off and the recording as MET's answer. The run must send
 * exactly the recorded request, must not fail, and must give at least one item and no item with
 * an error. A recording of features gives one item per feature.
 */
export async function simplifiedItemsOf(
	resource: string,
	operation: string,
	settings: Setting[],
	file: string,
): Promise<Item[]> {
	const alone = await runNode({
		resource,
		operation,
		items: [settings],
		answers: everyRequest(file),
		continueOnFail: false,
	});
	expect(alone.sent.length, `requests of the input alone with ${file}`).toBe(1);
	expectRecordedRequest(alone.sent[0], file, `the input alone with ${file}`);
	const items = outputItems(alone);
	expect(items.length, `simplified items of ${file}`).toBeGreaterThan(0);
	if (file.endsWith('.json')) {
		const body = JSON.parse(readFileSync(repoFile(file), 'utf8')) as { features?: unknown[] };
		if (Array.isArray(body.features)) {
			expect(items.length, `simplified items of ${file}, one per feature`).toBe(body.features.length);
		}
	}
	for (const item of items) {
		expect(Object.prototype.hasOwnProperty.call(item.json, 'error'), `an item of ${file} holds error`).toBe(false);
	}
	return items;
}

/**
 * The input error the node gives for one input item alone, with Continue On Fail off and the
 * answers given standing ready. The run must send no request and throw an input error.
 */
export async function refusalOf(
	resource: string,
	operation: string,
	settings: Setting[],
	answers: Answer[],
	label: string,
): Promise<Error> {
	const alone = await runNode({ resource, operation, items: [settings], answers, continueOnFail: false });
	expect(alone.sent, `${label}: requests sent`).toStrictEqual([]);
	return inputError(alone, label);
}

/** Expects the error to be of the same class and to have the same message as the expected one. */
export function expectSameError(actual: unknown, expected: Error, label: string): void {
	expect((actual as Error).constructor, `${label}: the kind of error`).toBe(expected.constructor);
	expect((actual as Error).message, `${label}: the message`).toBe(expected.message);
}

/** Expects the items to be the simplified items given, in order, each paired with input item n. */
export function expectSimplified(actual: Item[], expected: Item[], pairedWith: number, label: string): void {
	expect(actual.length, `${label}: number of items`).toBe(expected.length);
	actual.forEach((item, index) => {
		expect(comparable(item), `${label}: item ${index + 1}`).toStrictEqual(comparable(expected[index] as Item));
		expect(pairedIndex(item), `${label}: item ${index + 1} is paired with`).toBe(pairedWith);
	});
}
