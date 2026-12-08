// Criterion 4 of ROA-77: every row of the scenarios runs through the node, with MET's answers served
// by the test. The tests of scenarios 1 and 2 fail before the change and pass after it. The tests
// of scenario 3 pass before and after it. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	emptyAnswers,
	expectFirstTotal,
	expectNoFailure,
	expectNoItems,
	expectOneTideRequest,
	expectTotalItems,
	expectUnreadableStop,
	outputs,
	runTide,
} from './harness.mts';

describe('ROA-77 criterion 4', () => {
	it('every row of scenario 1 gives no items and does not fail after one request', async () => {
		for (const answer of emptyAnswers) {
			for (const output of outputs) {
				const label = `Output ${output} and ${answer}`;
				const result = await runTide({ output, answer, continueOnFail: false });
				expectOneTideRequest(result, label);
				expectNoItems(result, label);
				expectNoFailure(result, label);
			}
		}
	}, 60_000);

	it('every row of scenario 2 gives no items and no error item under Continue On Fail after one request', async () => {
		for (const answer of emptyAnswers) {
			for (const output of outputs) {
				const label = `Continue On Fail, Output ${output} and ${answer}`;
				const result = await runTide({ output, answer, continueOnFail: true });
				expectOneTideRequest(result, label);
				expectNoItems(result, label);
				expectNoFailure(result, label);
			}
		}
	}, 60_000);

	it('every row of scenario 3 with a table and no rows still stops with the unreadable answer', async () => {
		for (const output of outputs) {
			const label = `Output ${output} and a table with no rows`;
			const result = await runTide({ output, answer: 'status 200 with a table and no rows', continueOnFail: false });
			expectOneTideRequest(result, label);
			expectUnreadableStop(result, label);
		}
	}, 60_000);

	it('the recorded Oslo table still gives 721 items with total and source, the first with total 0.4', async () => {
		const label = 'Output Selected Fields with Fields total and the recorded table';
		const result = await runTide({ output: 'Selected Fields', answer: 'the recorded table', continueOnFail: false });
		const items = expectTotalItems(result, 721, label);
		expectFirstTotal(items, 0.4, label);
	}, 60_000);
});
