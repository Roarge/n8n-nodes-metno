// Criterion 5 of ROA-78: every row of the four scenarios runs through the node, with MET's answers
// served by the test, and gives the outcome the issue asks for, which the node before the change
// does not give. See README.md in this directory.

import { afterEach, describe, it } from 'vitest';
import {
	expectItemCount,
	expectRequests,
	expectUnreadable,
	expectUnreadableItem,
	notJsonAnswer,
	operations,
	outputRows,
	recordedAnswer,
	releaseClock,
	runNode,
	setClock,
} from './harness.mts';

const plainText = notJsonAnswer('text/plain;charset=UTF-8', 'not json');

afterEach(() => {
	releaseClock();
});

describe('ROA-78 criterion 5', () => {
	it('plain text on every JSON operation in Simplified output is the unreadable answer after one request', async () => {
		for (const row of operations) {
			const label = `${row.resource} ${row.operation}`;
			const result = await runNode({
				resource: row.resource,
				operation: row.operation,
				output: 'Simplified',
				answer: plainText,
				continueOnFail: false,
				staticData: '{}',
			});
			expectRequests(result, 1, label);
			expectUnreadable(result, label);
		}
	}, 60_000);

	it('a body that is not JSON in Raw and Selected Fields output is the unreadable answer after one request', async () => {
		for (const row of outputRows) {
			const label = `${row.resource} ${row.operation}, Output ${row.output}, content type ${row.contentType}`;
			const result = await runNode({
				resource: row.resource,
				operation: row.operation,
				output: row.output,
				answer: notJsonAnswer(row.contentType, row.body),
				continueOnFail: false,
				staticData: '{}',
			});
			expectRequests(result, 1, label);
			expectUnreadable(result, label);
		}
	}, 60_000);

	it('plain text under Continue On Fail gives one error item paired with input item 0 on every JSON operation', async () => {
		for (const row of operations) {
			const label = `${row.resource} ${row.operation}`;
			const result = await runNode({
				resource: row.resource,
				operation: row.operation,
				output: 'Simplified',
				answer: plainText,
				continueOnFail: true,
				staticData: '{}',
			});
			expectRequests(result, 1, label);
			expectUnreadableItem(result, label);
		}
	}, 60_000);

	it('plain text is not stored, so a new execution one minute later sends a request and gives the recorded items', async () => {
		for (const row of operations) {
			const label = `${row.resource} ${row.operation}`;
			setClock('2026-12-07T12:00:00Z');
			const first = await runNode({
				resource: row.resource,
				operation: row.operation,
				output: 'Simplified',
				answer: plainText,
				continueOnFail: false,
				staticData: '{}',
			});
			expectUnreadable(first, `${label}, the first run`);

			setClock('2026-12-07T12:01:00Z');
			const again = await runNode({
				resource: row.resource,
				operation: row.operation,
				output: 'Simplified',
				answer: recordedAnswer(row.recording),
				continueOnFail: false,
				staticData: first.staticData,
			});
			expectRequests(again, 1, `${label}, the second run`);
			expectItemCount(again, row.count, `${label}, the second run`);
		}
	}, 60_000);
});
