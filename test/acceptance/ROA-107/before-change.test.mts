// Criterion 6 of ROA-107: every row of the scenarios of criteria 1 to 5 runs through the node or the
// trigger, with MET's answers served by the test, and gives the outcome the issue asks for, which
// the code before the change does not give. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	continueRows,
	currentFixture,
	domainRows,
	exampleFixture,
	exampleLanguageRows,
	expectErrorItemFirst,
	expectOnlySecondRequest,
	expectRefused,
	expectRemainingSimplified,
	expectTriggerRefused,
	manualSettings,
	parseInput,
	pollRows,
	recordedAnswer,
	runNode,
	runTrigger,
	type RefusalRow,
} from './harness.mts';

async function expectEveryRowRefused(rows: RefusalRow[]): Promise<void> {
	for (const row of rows) {
		const result = await runNode({
			resource: 'Weather Alert',
			operation: row.operation,
			items: [parseInput(row.input)],
			answer: recordedAnswer(row.answer),
			continueOnFail: false,
		});
		expectRefused(result, `Weather Alert ${row.operation} with ${row.input}`);
	}
}

describe('ROA-107 criterion 6', () => {
	it('each Geographic Domain row of criterion 1 stops Get Many with an input error and sends no request', async () => {
		await expectEveryRowRefused(domainRows);
	}, 60_000);

	it('each Language row of criterion 2 stops Get Examples with an input error and sends no request', async () => {
		await expectEveryRowRefused(exampleLanguageRows);
	}, 60_000);

	it('each row of criterion 3 gives an error item for the first item and runs the second', async () => {
		for (const row of continueRows) {
			const label = `Weather Alert ${row.operation} with ${row.refused}`;
			const setup = {
				resource: 'Weather Alert',
				operation: row.operation,
				items: [parseInput(row.refused), parseInput(row.good)],
			};
			const result = await runNode({ ...setup, answer: recordedAnswer(row.answer), continueOnFail: true });
			expectOnlySecondRequest(result, row.answer, label);
			await expectErrorItemFirst(setup, row.answer, result, label);
			await expectRemainingSimplified(setup, row.answer, result, label);
		}
	}, 60_000);

	it('each row of criterion 4 makes the first poll of the trigger raise an input error and send no request', async () => {
		for (const settings of pollRows) {
			const run = await runTrigger(
				{ settings: parseInput(settings), includeActive: false, answerFile: currentFixture },
				'trigger',
			);
			expectTriggerRefused(run, `the poll with ${settings}`);
		}
	}, 60_000);

	it('the manual run of criterion 5 raises an input error and sends no request', async () => {
		const run = await runTrigger({ settings: parseInput(manualSettings), answerFile: exampleFixture }, 'manual');
		expectTriggerRefused(run, `the manual run with ${manualSettings}`);
	}, 60_000);
});
