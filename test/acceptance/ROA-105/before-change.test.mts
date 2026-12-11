// Criterion 4 of ROA-105: every row of criterion 1 and the scenario of criterion 3 run through the
// node, with MET's answers served by the test, and give the outcome the issue asks for, which the
// node before the change does not give. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	continueScenario,
	dotMessage,
	expectErrorItemFirst,
	expectOnlySecondRequest,
	expectRefusedWith,
	expectRemainingSimplified,
	exponentRows,
	parseInput,
	recordedAnswer,
	runNode,
} from './harness.mts';

describe('ROA-105 criterion 4', () => {
	it('every row of criterion 1 sends no request and stops with the input error naming its parameter', async () => {
		for (const row of exponentRows) {
			const result = await runNode({
				resource: row.resource,
				operation: row.operation,
				items: [parseInput(row.input)],
				answer: recordedAnswer(row.answer),
				continueOnFail: false,
			});
			expectRefusedWith(result, dotMessage(row.parameter), `${row.resource} ${row.operation} with ${row.input}`);
		}
	}, 60_000);

	it('the scenario of criterion 3 gives an error item for the first item and runs the second', async () => {
		const { resource, operation, answer, message } = continueScenario;
		const good = parseInput(continueScenario.good);
		const result = await runNode({
			resource,
			operation,
			items: [parseInput(continueScenario.refused), good],
			answer: recordedAnswer(answer),
			continueOnFail: true,
		});
		expectOnlySecondRequest(result, answer, 'criterion 3');
		expectErrorItemFirst(result, message, 'criterion 3');
		await expectRemainingSimplified(resource, operation, good, answer, result, 'criterion 3');
	}, 60_000);
});
