// Criterion 3 of ROA-81: every scenario of ids.feature runs through the trigger, every row of the
// outline of criterion 2 included, with MET's answers served by the test. Each test checks the
// same outcomes as its scenario. The test of scenario 1 fails before the change and passes after
// it. The tests of scenario 2 pass before the change and after it. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	described,
	describedText,
	emptyWith,
	expectIfModifiedSince,
	expectItemsInAndNotIn,
	expectNothing,
	expectRequestCount,
	jsonType,
	noFilterFile,
	noFilterImsFile,
	TriggerSession,
} from './harness.mts';

const settings = 'Language "no" and Include Alerts Active at Start off';

async function inSession(body: (session: TriggerSession) => Promise<void>): Promise<void> {
	const session = new TriggerSession(settings);
	try {
		await body(session);
	} finally {
		session.end();
	}
}

// Scenario 2 for one row of its examples. What the poll of 21:35 emits or raises is not checked.
async function afterAnswerWithoutList(text: string): Promise<void> {
	await inSession(async (session) => {
		await session.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);
		session.setClock('2026-12-03T21:35:00Z');
		session.answerWith(describedText(200, jsonType, [['Last-Modified', 'Thu, 03 Dec 2026 21:34:00 GMT']], text));
		expectRequestCount(await session.poll(), 1);
		session.setClock('2026-12-03T21:46:00Z');
		session.answerWith(
			emptyWith(304, [
				['Date', 'Thu, 03 Dec 2026 21:46:00 GMT'],
				['Expires', 'Thu, 03 Dec 2026 21:47:10 GMT'],
			]),
		);
		const run = await session.poll();
		expectIfModifiedSince(run, 'Thu, 03 Dec 2026 21:34:00 GMT');
		expectNothing(run);
	});
}

describe('ROA-81 criterion 3', () => {
	it('scenario 1 emits the 18 ids that left the feed more than 7 days before, despite a 304 in between', async () => {
		await inSession(async (session) => {
			await session.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);
			await session.earlierPoll('2026-12-03T21:51:53Z', noFilterImsFile);
			session.setClock('2026-12-09T21:00:00Z');
			session.answerWith(
				emptyWith(304, [
					['Date', 'Wed, 09 Dec 2026 21:00:00 GMT'],
					['Expires', 'Wed, 09 Dec 2026 21:01:10 GMT'],
				]),
			);
			const revalidation = await session.poll();
			expectIfModifiedSince(revalidation, 'Thu, 03 Dec 2026 21:51:27 GMT');
			expectNothing(revalidation);
			session.setClock('2026-12-11T12:00:00Z');
			session.answerWith(
				described(200, jsonType, [['Last-Modified', 'Fri, 11 Dec 2026 11:59:00 GMT']], noFilterFile),
				noFilterFile,
			);
			expectItemsInAndNotIn(await session.poll(), 18, noFilterFile, noFilterImsFile);
		});
	});

	it('scenario 2 with the body {} gives a 304 that emits nothing and raises nothing', async () => {
		await afterAnswerWithoutList('{}');
	});

	it('scenario 2 with the body null gives a 304 that emits nothing and raises nothing', async () => {
		await afterAnswerWithoutList('null');
	});

	it('scenario 2 with a features list holding one empty object gives a 304 that emits nothing and raises nothing', async () => {
		await afterAnswerWithoutList('{"features":[{}]}');
	});
});
