// Criterion 4 of ROA-86: every scenario of answers.feature runs through the trigger, with MET's
// answers served by the test, and checks the same outcomes as its scenario. See README.md in this
// directory.

import { describe, it } from 'vitest';
import {
	described,
	exampleEnFile,
	expectIfModifiedSince,
	expectNewItems,
	expectNoItem,
	expectRaised,
	expectRaisedNothing,
	expectRequestCount,
	expectSampleItem,
	feedLastModified,
	firstExampleId,
	noFilterFile,
	noFilterImsFile,
	recordedAnswer,
	TriggerSession,
	unrecognisedPath,
	type DescribedName,
} from './harness.mts';

async function inSession(settings: string, body: (session: TriggerSession) => Promise<void>): Promise<void> {
	const session = new TriggerSession(settings);
	try {
		await body(session);
	} finally {
		session.end();
	}
}

// The first poll at 21:19:31, then a poll at 21:35:00 answered as given. Gives that run.
async function pollAnsweredWith(session: TriggerSession, answer: DescribedName) {
	await session.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);
	session.setClock('2026-12-03T21:35:00Z');
	session.answerWith(described(answer));
	const run = await session.poll();
	expectRequestCount(run, 1);
	return run;
}

// The poll at 21:51:53 answered with ma-current-nofilter-ims.json.
async function laterPoll(session: TriggerSession) {
	session.setClock('2026-12-03T21:51:53Z');
	session.answerWith(recordedAnswer(noFilterImsFile), noFilterImsFile);
	return session.poll();
}

const pollSettings = 'Language "no" and Include Alerts Active at Start off';

describe('ROA-86 criterion 4', () => {
	it('a poll answered with a 204 raises nothing, emits nothing and keeps the stored feed and ids', async () => {
		await inSession(pollSettings, async (session) => {
			const run = await pollAnsweredWith(session, 'a 204');
			expectRaisedNothing(run);
			expectNoItem(run);
			const next = await laterPoll(session);
			expectIfModifiedSince(next, feedLastModified);
			expectNewItems(next, 24, noFilterImsFile, noFilterFile);
		});
	});

	it('a poll answered with an empty 200 raises nothing, emits nothing and keeps the stored ids', async () => {
		await inSession(pollSettings, async (session) => {
			const run = await pollAnsweredWith(session, 'an empty 200');
			expectRaisedNothing(run);
			expectNoItem(run);
			const next = await laterPoll(session);
			expectNewItems(next, 24, noFilterImsFile, noFilterFile);
		});
	});

	it('a poll answered with a 204 with an HTML type raises the input error and keeps the stored feed and ids', async () => {
		await inSession(pollSettings, async (session) => {
			const run = await pollAnsweredWith(session, 'a 204 with an HTML type');
			expectRaised(run, 'an input error', unrecognisedPath, 'configuration-invalid');
			expectNoItem(run);
			const next = await laterPoll(session);
			expectIfModifiedSince(next, feedLastModified);
			expectNewItems(next, 24, noFilterImsFile, noFilterFile);
		});
	});

	it('a manual run answered with a 204 raises nothing and returns no item', async () => {
		await inSession('Language "en"', async (session) => {
			session.setClock('2026-12-03T21:49:53Z');
			session.answerWith(described('a 204'));
			const run = await session.manual();
			expectRequestCount(run, 1);
			expectRaisedNothing(run);
			expectNoItem(run);
		});
	});

	it('a manual run answered with a 204 with an HTML type raises the input error and stores nothing', async () => {
		await inSession('Language "en"', async (session) => {
			session.setClock('2026-12-03T21:49:53Z');
			session.answerWith(described('a 204 with an HTML type'));
			const failed = await session.manual();
			expectRequestCount(failed, 1);
			expectRaised(failed, 'an input error', unrecognisedPath, 'configuration-invalid');
			session.setClock('2026-12-03T21:50:53Z');
			session.answerWith(recordedAnswer(exampleEnFile), exampleEnFile);
			const again = await session.manual();
			expectIfModifiedSince(again, undefined);
			expectSampleItem(again, 1, firstExampleId, true);
		});
	});
});
