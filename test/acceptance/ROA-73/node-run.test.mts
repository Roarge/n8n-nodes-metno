// Criterion 3 of ROA-73: both scenarios of expression-error.feature run through the node, with
// MET's answers served by the test. The test of scenario 1 fails before the change and passes after
// it. The test of scenario 2 passes before and after. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	bergenFixture,
	bergenSettings,
	expectErrorItemThenBergen,
	expectThrownUnchanged,
	makeExpressionError,
	recordedAnswer,
	runNode,
	simplifiedItemsOf,
} from './harness.mts';

describe('ROA-73 criterion 3', () => {
	it('with Continue On Fail off the expression error from Latitude leaves the node as the very object thrown', async () => {
		const thrown = makeExpressionError();
		const result = await runNode({
			resource: 'Forecast',
			operation: 'Get',
			items: [
				[
					['Detail', 'Compact'],
					['Latitude', { throws: thrown }],
				],
			],
			answers: [],
			continueOnFail: false,
		});
		expect(result.sent, 'requests sent').toStrictEqual([]);
		expectThrownUnchanged(result, thrown, 'scenario 1');
	});

	it('under Continue On Fail the expression error of the first item gives an error item and the second item still runs', async () => {
		const expected = await simplifiedItemsOf('Forecast', 'Get', bergenSettings, bergenFixture);
		const result = await runNode({
			resource: 'Forecast',
			operation: 'Get',
			items: [
				[
					['Detail', 'Compact'],
					['Latitude', { throws: makeExpressionError() }],
				],
				bergenSettings,
			],
			answers: [recordedAnswer(bergenFixture)],
			continueOnFail: true,
		});
		expectErrorItemThenBergen(result, expected, 'scenario 2');
	});
});
