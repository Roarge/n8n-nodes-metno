// Criterion 5 of ROA-71: the scenarios of criteria 1, 3 and 4 run through the node, with MET's
// answers served by the test, and give the outcome the issue asks for, which the node before the
// change does not give. The rows of criterion 2 give the same outcome before and after the change.
// See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	countyDescriptionPart,
	expectRecordedRequest,
	expectSimplified,
	inputError,
	marineFixture,
	outputItems,
	pairedIndex,
	parameterDescription,
	parseInput,
	recordedAnswer,
	refusalOf,
	rows,
	runNode,
	simplifiedItemsOf,
	splitUrl,
	type Setting,
} from './harness.mts';

const marineSettings: Setting[] = [
	['Language', 'en'],
	['Geographic Domain', 'marine'],
];

describe('ROA-71 criterion 5', () => {
	it('each scenario of criteria 1, 3 and 4 runs through the node with MET answers served by the test', async () => {
		// Criterion 1: Continue On Fail on, the first item refused, the second answered.
		for (const row of rows) {
			const label = `${row.resource} ${row.operation} with ${row.refused}`;
			const refused = parseInput(row.refused);
			const good = parseInput(row.good);
			const message = await refusalOf(row.resource, row.operation, refused);
			const expected = await simplifiedItemsOf(row.resource, row.operation, good, row.answer);
			const result = await runNode({
				resource: row.resource,
				operation: row.operation,
				items: [refused, good],
				answers: [recordedAnswer(row.answer)],
				continueOnFail: true,
			});
			expect(result.sent.length, `${label}: requests sent`).toBe(1);
			expectRecordedRequest(result.sent[0], row.answer, `${label}: the request of the second item`);
			const items = outputItems(result);
			expect(items[0]?.json, `${label}: the first output item`).toStrictEqual({ error: message });
			expect(pairedIndex(items[0] as never), `${label}: the first output item is paired with`).toBe(0);
			expectSimplified(items.slice(1), expected, 1, `${label}: the remaining output items`);
		}

		// Criterion 3: a filter whose expression resolves to null is left out.
		const marineItems = await simplifiedItemsOf('Weather Alert', 'Get Many', marineSettings, marineFixture);
		const nullFilters: Array<[string, Setting[]]> = [
			['County', [['County', null]]],
			['Event', [['Event', null]]],
			['Incident Name', [['Incident Name', null]]],
			['Latitude and Longitude, both', [['Latitude', null], ['Longitude', null]]],
		];
		for (const [filter, settings] of nullFilters) {
			const label = `${filter} set to null`;
			const result = await runNode({
				resource: 'Weather Alert',
				operation: 'Get Many',
				items: [[...marineSettings, ...settings]],
				answers: [recordedAnswer(marineFixture)],
				continueOnFail: false,
			});
			expect(result.failure, `${label}: execute threw`).toBeUndefined();
			expect(result.sent.length, `${label}: requests sent`).toBe(1);
			const url = result.sent[0] as string;
			expect(url.split('?')[0], `${label}: the request path`).toBe(
				'https://api.met.no/weatherapi/metalerts/2.0/current.json',
			);
			expect(splitUrl(url).query, `${label}: the query`).toStrictEqual(['geographicDomain=marine', 'lang=en']);
			expectSimplified(outputItems(result), marineItems, 0, `${label}: the output items`);
		}

		// Criterion 3: a null Longitude with a Latitude is half a point.
		const halfPoint = await runNode({
			resource: 'Weather Alert',
			operation: 'Get Many',
			items: [[['Language', 'en'], ['Latitude', '60.3913']]],
			answers: [],
			continueOnFail: false,
		});
		const halfPointError = inputError(halfPoint, 'Longitude left empty');
		const nullLongitude = await runNode({
			resource: 'Weather Alert',
			operation: 'Get Many',
			items: [[['Language', 'en'], ['Latitude', '60.3913'], ['Longitude', null]]],
			answers: [],
			continueOnFail: false,
		});
		expect(nullLongitude.sent, 'requests sent for a null Longitude').toStrictEqual([]);
		const nullLongitudeError = inputError(nullLongitude, 'a null Longitude');
		expect(nullLongitudeError.constructor, 'the kind of error for a null Longitude').toBe(halfPointError.constructor);
		expect(nullLongitudeError.message, 'the message for a null Longitude').toBe(halfPointError.message);

		// Criterion 4: the County description.
		expect(await parameterDescription('Weather Alert', 'Get Many', 'County')).toContain(countyDescriptionPart);
	}, 60_000);

	it('each row of criterion 2 stops the node at the refused item without a request', async () => {
		for (const row of rows) {
			const label = `${row.resource} ${row.operation} with ${row.refused}`;
			const refused = parseInput(row.refused);
			const message = await refusalOf(row.resource, row.operation, refused);
			const result = await runNode({
				resource: row.resource,
				operation: row.operation,
				items: [refused, parseInput(row.good)],
				answers: [recordedAnswer(row.answer)],
				continueOnFail: false,
			});
			expect(result.sent, `${label}: requests sent`).toStrictEqual([]);
			expect(inputError(result, label).message, `${label}: the message`).toBe(message);
		}
	}, 60_000);
});
