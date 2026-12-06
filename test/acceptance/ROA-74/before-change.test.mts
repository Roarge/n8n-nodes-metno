// Criterion 3 of ROA-74: every row of both scenarios runs through the node, with MET's answers
// served by the test, and gives the outcome the issue asks for, which the node before the change
// does not give. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	englishFixture,
	englishItems,
	englishSettings,
	expectOneRequestPerItem,
	expectSimplified,
	expectUnreadableItemFirst,
	expectUnreadableStop,
	marineSettings,
	outputItems,
	recordedAnswer,
	rowAnswer,
	rows,
	runNode,
} from './harness.mts';

describe('ROA-74 criterion 3', () => {
	it('every row of scenario 1 stops the node with the unreadable answer after one request', async () => {
		for (const row of rows) {
			const label = `the ${row.body} body with content-encoding ${row.encoding}`;
			const result = await runNode({
				items: [marineSettings],
				answers: [rowAnswer(row)],
				continueOnFail: false,
			});
			expect(result.sent.length, `${label}: requests sent`).toBe(1);
			expectUnreadableStop(result, label);
		}
	}, 60_000);

	it('every row of scenario 2 gives an error item for the first item and the alerts of the second', async () => {
		const expected = await englishItems();
		for (const row of rows) {
			const label = `the ${row.body} body with content-encoding ${row.encoding}`;
			const result = await runNode({
				items: [marineSettings, englishSettings],
				answers: [rowAnswer(row), recordedAnswer(englishFixture)],
				continueOnFail: true,
			});
			expectOneRequestPerItem(result, label);
			const items = outputItems(result);
			expectUnreadableItemFirst(items, label);
			expectSimplified(items.slice(1), expected, 1, `${label}: the remaining output items`);
		}
	}, 60_000);
});
