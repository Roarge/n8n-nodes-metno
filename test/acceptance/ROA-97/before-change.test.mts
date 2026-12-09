// Criterion 4 of ROA-97: every row of the scenarios of criteria 1 to 3 runs through the node, with
// MET's answers served by the test, and gives the outcome the issue asks for, which the node
// before the change does not give. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	brotliLabelledAnswer,
	expectExactKeys,
	expectFirstItemOutput,
	expectRequests,
	expectSameItems,
	firstItemAlone,
	fixtureJson,
	followingItems,
	forecastFirst,
	forecastSecond,
	outputItems,
	recordedAnswer,
	runNode,
	settingsOf,
	simplifiedItemsOf,
	simplifiedRows,
	type Answer,
	type Item,
	type NodeSetup,
} from './harness.mts';

/**
 * Runs two input items with Continue On Fail set, checks that two requests are sent and that the
 * output of input item 0 is what that item alone gives with Continue On Fail off, and gives the
 * output items and how many of them belong to input item 0.
 */
async function runTwo(
	setup: NodeSetup,
	first: string,
	second: string,
	answers: Answer[],
	label: string,
): Promise<{ items: Item[]; firstCount: number }> {
	const items = [settingsOf(first), settingsOf(second)];
	const result = await runNode({ ...setup, items, answers, continueOnFail: true });
	expectRequests(result, 2, label);
	const output = outputItems(result, `${label} with Continue On Fail`);
	const expected = await firstItemAlone(setup, items[0] ?? [], answers[0] as Answer);
	const firstCount = expectFirstItemOutput(output, expected, label);
	return { items: output, firstCount };
}

describe('ROA-97 criterion 4', () => {
	it('every row of the Simplified scenario runs the second input item after the lf-status answer', async () => {
		for (const row of simplifiedRows) {
			const label = `${row.resource} ${row.operation}`;
			const setup: NodeSetup = { resource: row.resource, operation: row.operation, output: 'Simplified' };
			const { items, firstCount } = await runTwo(
				setup,
				row.first,
				row.second,
				[recordedAnswer('lf-status'), recordedAnswer(row.good)],
				label,
			);
			const following = followingItems(items, firstCount, row.count, 1, label);
			const expected = await simplifiedItemsOf(setup, settingsOf(row.second), row.good, row.count);
			expectSameItems(following, expected, `${label}: the items of ${row.good}`);
		}
	}, 120_000);

	it('the Selected Fields scenario runs the second input item after the lf-status answer', async () => {
		const label = 'Forecast Get with Selected Fields';
		const { items, firstCount } = await runTwo(
			{ resource: 'Forecast', operation: 'Get', output: 'Selected Fields', fields: 'air_temperature' },
			forecastFirst,
			forecastSecond,
			[recordedAnswer('lf-status'), recordedAnswer('lf-compact-bergen')],
			label,
		);
		const following = followingItems(items, firstCount, 83, 1, label);
		expectExactKeys(following, ['air_temperature', 'source'], label);
	}, 60_000);

	it('the Raw scenario runs the second input item after an answer with content-encoding br', async () => {
		const label = 'Forecast Get with Raw';
		const { items, firstCount } = await runTwo(
			{ resource: 'Forecast', operation: 'Get', output: 'Raw' },
			forecastFirst,
			forecastSecond,
			[brotliLabelledAnswer(), recordedAnswer('lf-compact-bergen')],
			label,
		);
		const following = followingItems(items, firstCount, 1, 1, label);
		expect(following[0]?.json.data, `${label}: the data of the item of input item 1`).toStrictEqual(
			fixtureJson('lf-compact-bergen'),
		);
	}, 60_000);
});
