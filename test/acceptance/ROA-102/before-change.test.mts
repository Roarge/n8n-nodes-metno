// Criterion 5 of ROA-102: every row of the scenarios of criteria 1 to 4 runs through the node, with
// MET's answers served by the test, and gives the outcome the issue asks for, which the node before
// the change does not give. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	areaClassRows,
	continueRows,
	detailRows,
	expectErrorItemFirst,
	expectOnlySecondRequest,
	expectRefused,
	expectRemainingSimplified,
	languageRows,
	parseInput,
	recordedAnswer,
	runNode,
	type RefusalRow,
} from './harness.mts';

async function expectEveryRowRefused(rows: RefusalRow[]): Promise<void> {
	for (const row of rows) {
		const result = await runNode({
			resource: row.resource,
			operation: row.operation,
			items: [parseInput(row.input)],
			answer: recordedAnswer(row.answer),
			continueOnFail: false,
		});
		expectRefused(result, `${row.resource} ${row.operation} with ${row.input}`);
	}
}

describe('ROA-102 criterion 5', () => {
	it('each Detail row of criterion 1 stops the node with an input error and sends no request', async () => {
		await expectEveryRowRefused(detailRows);
	}, 60_000);

	it('each Area Class row of criterion 2 stops the node with an input error and sends no request', async () => {
		await expectEveryRowRefused(areaClassRows);
	}, 60_000);

	it('each Language row of criterion 3 stops the node with an input error and sends no request', async () => {
		await expectEveryRowRefused(languageRows);
	}, 60_000);

	it('each row of criterion 4 gives an error item for the first item and runs the second', async () => {
		for (const row of continueRows) {
			const label = `${row.resource} ${row.operation} with ${row.refused}`;
			const setup = {
				resource: row.resource,
				operation: row.operation,
				items: [parseInput(row.refused), parseInput(row.good)],
			};
			const result = await runNode({ ...setup, answer: recordedAnswer(row.answer), continueOnFail: true });
			expectOnlySecondRequest(result, row.answer, label);
			await expectErrorItemFirst(setup, row.answer, result, label);
			await expectRemainingSimplified(setup, row.answer, result, label);
		}
	}, 60_000);
});
