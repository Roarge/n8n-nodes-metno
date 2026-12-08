// Criterion 3 of ROA-80: every row of the two scenarios of answers.feature runs through the
// trigger, with MET's answers served by the test, and checks the same outcomes as its scenario.
// See README.md in this directory.

import { describe, it } from 'vitest';
import { recordedAnswer } from '../ROA-34/harness.mts';
import {
	described,
	exampleEnFile,
	expectIfModifiedSince,
	expectNewItems,
	expectNothingAfterError,
	expectRaised,
	expectRequestCount,
	expectSample,
	feedLastModified,
	firstExampleId,
	noFilterFile,
	noFilterImsFile,
	TriggerSession,
	unreadable,
	unrecognisedPath,
	type DescribedName,
} from './harness.mts';

interface Row {
	answer: DescribedName;
	error: string;
	message: string;
	cause: string;
}

const pathRow = (answer: DescribedName): Row => ({
	answer,
	error: 'an input error',
	message: unrecognisedPath,
	cause: 'configuration-invalid',
});

const htmlRow = pathRow('an HTML page');
const redirectRow = pathRow('a redirect to the documentation');
const notJsonRow: Row = {
	answer: 'a body that is not JSON',
	error: 'an API error',
	message: unreadable,
	cause: 'temporarily-unavailable',
};

async function inSession(settings: string, body: (session: TriggerSession) => Promise<void>): Promise<void> {
	const session = new TriggerSession(settings);
	try {
		await body(session);
	} finally {
		session.end();
	}
}

// Scenario 1: a poll raises the error and keeps the stored entry of the feed and the stored ids.
async function pollRow(row: Row): Promise<void> {
	await inSession('Language "no" and Include Alerts Active at Start off', async (session) => {
		await session.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);
		session.setClock('2026-12-03T21:35:00Z');
		session.answerWith(described(row.answer));
		const failed = await session.poll();
		expectRequestCount(failed, 1);
		expectRaised(failed, row.error, row.message, row.cause);
		expectNothingAfterError(failed);
		session.setClock('2026-12-03T21:51:53Z');
		session.answerWith(recordedAnswer(noFilterImsFile), noFilterImsFile);
		const next = await session.poll();
		expectIfModifiedSince(next, feedLastModified);
		expectNewItems(next, 24, noFilterImsFile, noFilterFile);
	});
}

// Scenario 2: a manual run raises the error and stores nothing for example.json.
async function manualRow(row: Row): Promise<void> {
	await inSession('Language "en"', async (session) => {
		session.setClock('2026-12-03T21:49:53Z');
		session.answerWith(described(row.answer));
		const failed = await session.manual();
		expectRequestCount(failed, 1);
		expectRaised(failed, row.error, row.message, row.cause);
		session.setClock('2026-12-03T21:50:53Z');
		session.answerWith(recordedAnswer(exampleEnFile), exampleEnFile);
		const again = await session.manual();
		expectIfModifiedSince(again, undefined);
		expectSample(again, 1, firstExampleId, true, false);
	});
}

describe('ROA-80 criterion 3', () => {
	it('a poll answered with an HTML page raises the input error and keeps the stored feed and ids', async () => {
		await pollRow(htmlRow);
	});

	it('a poll answered with a redirect to the documentation raises the input error and keeps the stored feed and ids', async () => {
		await pollRow(redirectRow);
	});

	it('a poll answered with a body that is not JSON raises the API error and keeps the stored feed and ids', async () => {
		await pollRow(notJsonRow);
	});

	it('a manual run answered with an HTML page raises the input error and stores nothing', async () => {
		await manualRow(htmlRow);
	});

	it('a manual run answered with a redirect to the documentation raises the input error and stores nothing', async () => {
		await manualRow(redirectRow);
	});

	it('a manual run answered with a body that is not JSON raises the API error and stores nothing', async () => {
		await manualRow(notJsonRow);
	});
});
