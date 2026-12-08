// Criterion 6 of ROA-82: every row of the five scenarios of white-space.feature runs through the
// node or the trigger, with MET's answers served by the test, and checks the same outcomes as its
// scenario. See README.md in this directory.

import { afterEach, describe, expect, it } from 'vitest';
import { recordedAnswer as recordedTriggerAnswer } from '../ROA-34/harness.mts';
import {
	expectItemCount,
	expectRequests,
	expectUnreadable,
	expectUnreadableItem,
	recordedAnswer as recordedNodeAnswer,
	releaseClock,
	runNode,
	setClock,
} from '../ROA-78/harness.mts';
import {
	emitted,
	exampleEnFile,
	expectIfModifiedSince,
	expectNewItems,
	expectNothingAfterError,
	expectRaised,
	expectRequestCount,
	feedLastModified,
	firstExampleId,
	noFilterFile,
	noFilterImsFile,
	TriggerSession,
	unreadable,
} from '../ROA-80/harness.mts';
import {
	bergenCount,
	bergenRecording,
	continueRows,
	expectNodeRequestWithoutIms,
	forecast,
	outputRows,
	whiteSpaceAnswer,
	whiteSpaceNames,
} from './harness.mts';

afterEach(() => {
	releaseClock();
});

async function inSession(settings: string, body: (session: TriggerSession) => Promise<void>): Promise<void> {
	const session = new TriggerSession(settings);
	try {
		await body(session);
	} finally {
		session.end();
	}
}

describe('ROA-82 criterion 6', () => {
	it('white space in every Output mode is the unreadable answer after one request', async () => {
		for (const row of outputRows) {
			const label = `Output ${row.output}, ${row.answer}`;
			const result = await runNode({
				...forecast,
				output: row.output,
				answer: whiteSpaceAnswer(row.answer),
				continueOnFail: false,
				staticData: '{}',
			});
			expectRequests(result, 1, label);
			expectUnreadable(result, label);
		}
	}, 60_000);

	it('white space under Continue On Fail gives one error item paired with input item 0', async () => {
		for (const row of continueRows) {
			const label = `Output ${row.output}, ${row.answer}`;
			const result = await runNode({
				...forecast,
				output: row.output,
				answer: whiteSpaceAnswer(row.answer),
				continueOnFail: true,
				staticData: '{}',
			});
			expectRequests(result, 1, label);
			expectUnreadableItem(result, label);
		}
	}, 60_000);

	it('white space is not stored, so a new execution one minute later sends a request without If-Modified-Since', async () => {
		for (const name of whiteSpaceNames) {
			setClock('2026-12-07T12:00:00Z');
			const first = await runNode({
				...forecast,
				output: 'Simplified',
				answer: whiteSpaceAnswer(name),
				continueOnFail: false,
				staticData: '{}',
			});
			expectUnreadable(first, `${name}, the first run`);

			setClock('2026-12-07T12:01:00Z');
			const again = await runNode({
				...forecast,
				output: 'Simplified',
				answer: recordedNodeAnswer(bergenRecording),
				continueOnFail: false,
				staticData: first.staticData,
			});
			expectNodeRequestWithoutIms(again, `${name}, the second run`);
			expectItemCount(again, bergenCount, `${name}, the second run`);
			releaseClock();
		}
	}, 60_000);

	it('a poll answered with white space raises the unreadable answer and keeps the stored feed and ids', async () => {
		for (const name of whiteSpaceNames) {
			await inSession('Language "no" and Include Alerts Active at Start off', async (session) => {
				await session.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);
				session.setClock('2026-12-03T21:35:00Z');
				session.answerWith(whiteSpaceAnswer(name));
				const failed = await session.poll();
				expectRequestCount(failed, 1);
				expectRaised(failed, 'an API error', unreadable, 'temporarily-unavailable');
				expectNothingAfterError(failed);
				session.setClock('2026-12-03T21:51:53Z');
				session.answerWith(recordedTriggerAnswer(noFilterImsFile), noFilterImsFile);
				const next = await session.poll();
				expectIfModifiedSince(next, feedLastModified);
				expectNewItems(next, 24, noFilterImsFile, noFilterFile);
			});
		}
	}, 60_000);

	it('a manual run answered with white space raises the unreadable answer and stores nothing', async () => {
		for (const name of whiteSpaceNames) {
			await inSession('Language "en"', async (session) => {
				session.setClock('2026-12-03T21:49:53Z');
				session.answerWith(whiteSpaceAnswer(name));
				const failed = await session.manual();
				expectRequestCount(failed, 1);
				expectRaised(failed, 'an API error', unreadable, 'temporarily-unavailable');
				session.setClock('2026-12-03T21:50:53Z');
				session.answerWith(recordedTriggerAnswer(exampleEnFile), exampleEnFile);
				const again = await session.manual();
				expectIfModifiedSince(again, undefined);
				const found = emitted(again);
				expect(found.length, `${name}: items returned`).toBe(1);
				expect(found[0]?.json.id, `${name}: the id of the item`).toBe(firstExampleId);
				expect(found[0]?.json.sample, `${name}: the sample field of the item`).toBe(true);
			});
		}
	}, 60_000);
});
