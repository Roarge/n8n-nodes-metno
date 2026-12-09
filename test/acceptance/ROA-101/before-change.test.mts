// Criterion 5 of ROA-101: every row of the scenarios of criteria 1 to 4 runs through the node, with
// MET's answers and the network fault served by the test, and gives the outcome the issue asks
// for, which the node before the change does not give. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	bergenPoint,
	bergenText,
	expectBergenRequestOnly,
	expectExactKeys,
	expectExpressionErrorItem,
	expectFirstItemOutput,
	expectOnlyErrorText,
	expectRequests,
	expectSameItems,
	firstItemAloneAfterFault,
	followingItems,
	itemsOf,
	networkFault,
	osloText,
	recordedAnswer,
	runNode,
	settingsOf,
	settingsOfText,
	simplifiedItemsOf,
	networkRows,
	type InputItem,
	type Setting,
} from './harness.mts';

describe('ROA-101 criterion 5', () => {
	it('every row of the network fault scenario runs the second input item after the first request fails', async () => {
		for (const row of networkRows) {
			const label = `${row.resource} ${row.operation}`;
			const setup = { resource: row.resource, operation: row.operation, common: [['Output', 'Simplified']] as Setting[] };
			const items: InputItem[] = [{ settings: settingsOf(row.first) }, { settings: settingsOf(row.second) }];
			const result = await runNode({
				...setup,
				items,
				replies: [networkFault, recordedAnswer(row.good)],
				continueOnFail: true,
			});
			expectRequests(result, 2, label);
			const output = itemsOf(result, `${label} with Continue On Fail`);
			const expected = await firstItemAloneAfterFault(setup, items[0] as InputItem);
			const firstCount = expectFirstItemOutput(output, expected, label);
			const following = followingItems(output, firstCount, row.count, 1, label);
			const simplified = await simplifiedItemsOf(row.resource, row.operation, settingsOf(row.second), row.good, row.count);
			expectSameItems(following, simplified, `${label}: the items of ${row.good}`);
		}
	}, 120_000);

	it('the second input item for the URL whose request failed on the network sends no request', async () => {
		const label = 'Forecast Get with the same point twice';
		const setup = { resource: 'Forecast', operation: 'Get', common: [['Output', 'Simplified']] as Setting[] };
		const items: InputItem[] = [{ settings: settingsOf(bergenPoint) }, { settings: settingsOf(bergenPoint) }];
		const result = await runNode({
			...setup,
			items,
			replies: [networkFault, recordedAnswer('lf-compact-bergen')],
			continueOnFail: true,
		});
		expectRequests(result, 1, label);
		const output = itemsOf(result, `${label} with Continue On Fail`);
		const expected = await firstItemAloneAfterFault(setup, items[0] as InputItem);
		const firstCount = expectFirstItemOutput(output, expected, label);
		const following = followingItems(output, firstCount, 1, 1, label);
		expectOnlyErrorText(following, label);
	}, 60_000);

	it('the expression error from Fields gives an error item and the second input item still runs', async () => {
		const label = 'Forecast Get with Selected Fields';
		const result = await runNode({
			resource: 'Forecast',
			operation: 'Get',
			common: [
				['Detail', 'Compact'],
				['Output', 'Selected Fields'],
			],
			items: [
				{ settings: settingsOfText(osloText), throwing: 'fields' },
				{ settings: settingsOfText(`${bergenText} and Fields "air_temperature"`) },
			],
			replies: [recordedAnswer('lf-compact-bergen')],
			continueOnFail: true,
		});
		expectBergenRequestOnly(result, label);
		const output = itemsOf(result, `${label} with Continue On Fail`);
		expectExpressionErrorItem(output, label);
		const following = followingItems(output, 1, 83, 1, label);
		expectExactKeys(following, ['air_temperature', 'source'], label);
	}, 60_000);

	it('the expression error from Output gives an error item and the second input item still runs', async () => {
		const label = 'Forecast Get with Output read from an expression';
		const common: Setting[] = [['Detail', 'Compact']];
		const second = settingsOfText(`${bergenText} and Output "Simplified"`);
		const result = await runNode({
			resource: 'Forecast',
			operation: 'Get',
			common,
			items: [{ settings: settingsOfText(osloText), throwing: 'output' }, { settings: second }],
			replies: [recordedAnswer('lf-compact-bergen')],
			continueOnFail: true,
		});
		expectBergenRequestOnly(result, label);
		const output = itemsOf(result, `${label} with Continue On Fail`);
		expectExpressionErrorItem(output, label);
		const expected = await simplifiedItemsOf('Forecast', 'Get', [...common, ...second], 'lf-compact-bergen');
		const following = followingItems(output, 1, expected.length, 1, label);
		expectSameItems(following, expected, `${label}: the items of lf-compact-bergen`);
	}, 60_000);
});
