// Criterion 4 of ROA-106: every row of the scenarios of criteria 1, 2 and 3 runs through the node,
// with MET's answers served by the test, and gives the outcome the issue asks for, which the node
// before the change does not give. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	comparable,
	defaultRows,
	emptyItem,
	everyRequest,
	expectRecordedRequest,
	expectRequest,
	expectSameError,
	expectSimplified,
	inputError,
	nullItem,
	outputItems,
	pairedIndex,
	recordedAnswer,
	refusalOf,
	requiredRows,
	runNode,
	simplifiedItemsOf,
	tideFile,
	type Setting,
} from './harness.mts';

describe('ROA-106 criterion 4', () => {
	it('each row of scenario 1 sends the default of the null parameter and outputs the items of the answer', async () => {
		for (const row of defaultRows) {
			const label = `${row.resource} ${row.operation} with ${row.parameter} null`;
			const result = await runNode({
				resource: row.resource,
				operation: row.operation,
				items: [nullItem(row.parameter, row.settings)],
				answers: [recordedAnswer(row.answer)],
				continueOnFail: false,
			});
			expect(result.sent.length, `${label}: requests sent`).toBe(1);
			expectRequest(result.sent[0], row.path, row.query, label);
			const items = outputItems(result);
			const expected = await simplifiedItemsOf(row.resource, row.operation, emptyItem(row.settings), row.answer);
			expect(items.map(comparable), `${label}: the output items`).toStrictEqual(expected.map(comparable));
		}
	}, 60_000);

	it('each row of scenario 2 stops the node with the input error of the parameter left empty and sends nothing', async () => {
		for (const row of requiredRows) {
			const label = `${row.resource} ${row.operation} with ${row.parameter} null`;
			const result = await runNode({
				resource: row.resource,
				operation: row.operation,
				items: [nullItem(row.parameter, row.settings)],
				answers: everyRequest(row.answer),
				continueOnFail: false,
			});
			expect(result.sent, `${label}: requests sent`).toStrictEqual([]);
			const error = inputError(result, label);
			const empty = await refusalOf(
				row.resource,
				row.operation,
				emptyItem(row.settings),
				everyRequest(row.answer),
				`${row.parameter} left empty`,
			);
			expectSameError(error, empty, label);
		}
	}, 60_000);

	it('scenario 3 gives an error item for the null Harbour and the items of oslo for the second input item', async () => {
		const first: Setting[] = [['Harbour', null]];
		const second: Setting[] = [['Harbour', 'oslo']];
		const result = await runNode({
			resource: 'Tide',
			operation: 'Get',
			items: [first, second],
			answers: everyRequest(tideFile),
			continueOnFail: true,
		});
		expect(result.sent.length, 'requests sent').toBe(1);
		expectRecordedRequest(result.sent[0], tideFile, 'the request of the second input item');
		const items = outputItems(result);
		expect(items.length, 'output items').toBeGreaterThan(0);
		const refusal = await refusalOf('Tide', 'Get', first, everyRequest(tideFile), 'the first input item alone');
		expect(items[0]?.json, 'the first output item').toStrictEqual({ error: refusal.message });
		expect(pairedIndex(items[0] as never), 'the first output item is paired with').toBe(0);
		const expected = await simplifiedItemsOf('Tide', 'Get', second, tideFile);
		expectSimplified(items.slice(1), expected, 1, 'the remaining output items');
	}, 60_000);
});
