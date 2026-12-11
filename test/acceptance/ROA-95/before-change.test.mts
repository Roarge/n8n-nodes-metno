// Criterion 3 of ROA-95: every scenario of sample-use.feature runs through the trigger, with MET's
// answers served by the test. Each test checks the same outcomes as its scenario, fails before the
// change and passes after it. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	countyOnePath,
	exampleEnFile,
	examplePath,
	expectApiError,
	expectBodiesStored,
	expectBodyKept,
	expectEmitsNothing,
	expectRequestCount,
	expectSample,
	failing,
	feedFile,
	firstExampleId,
	pollCounties,
	recorded,
	setCounty,
	TriggerSession,
} from './harness.mts';

const limiting = 'MET Norway is limiting requests from this n8n instance';
const testTimeoutMs = 60_000;

async function inSession(body: (session: TriggerSession) => Promise<void>): Promise<void> {
	const session = new TriggerSession('Language "en"');
	try {
		await body(session);
	} finally {
		session.end();
	}
}

describe('ROA-95 criterion 3', () => {
	it(
		'a sample served from the store during a quiet period is kept over County 01 and served again in the next quiet period',
		async () => {
			await inSession(async (session) => {
				session.setClock('2026-12-03T12:00:00Z');
				session.answerWith(recorded(exampleEnFile), exampleEnFile);
				const first = await session.manual();
				expectRequestCount(first, 1);
				expectSample(first, firstExampleId);

				await pollCounties(session, 1, 19, '2026-12-03T12:01:00Z', feedFile);
				expectBodiesStored(session, 20);

				session.setClock('2026-12-03T15:11:00Z');
				setCounty(session, '20');
				session.answerWith(failing(429));
				const refused = await session.poll();
				expectRequestCount(refused, 1);
				expectApiError(refused, limiting, 'rate-limited');

				session.setClock('2026-12-03T15:12:00Z');
				session.answerWith(recorded(exampleEnFile), exampleEnFile);
				const served = await session.manual();
				expectRequestCount(served, 0);
				expectSample(served, firstExampleId, true);

				session.setClock('2026-12-03T15:22:00Z');
				session.answerWith(recorded(feedFile), feedFile);
				const poll = await session.poll();
				expectRequestCount(poll, 1);
				expectEmitsNothing(poll);
				expectBodiesStored(session, 20);
				expectBodyKept(session, examplePath, true);
				expectBodyKept(session, countyOnePath, false);

				session.setClock('2026-12-03T15:32:00Z');
				setCounty(session, '21');
				session.answerWith(failing(429));
				const refusedAgain = await session.poll();
				expectRequestCount(refusedAgain, 1);
				expectApiError(refusedAgain, limiting, 'rate-limited');

				session.setClock('2026-12-03T15:33:00Z');
				session.answerWith(recorded(exampleEnFile), exampleEnFile);
				const last = await session.manual();
				expectRequestCount(last, 0);
				expectSample(last, firstExampleId, true);
			});
		},
		testTimeoutMs,
	);

	it(
		'a sample served from the store before its next allowed time is kept over County 01 and served again in a quiet period',
		async () => {
			await inSession(async (session) => {
				session.setClock('2026-12-03T12:00:00Z');
				session.answerWith(recorded(exampleEnFile), exampleEnFile);
				const first = await session.manual();
				expectRequestCount(first, 1);
				expectSample(first, firstExampleId);

				session.setClock('2026-12-03T12:01:00Z');
				setCounty(session, '01');
				session.answerWith(recorded(feedFile), feedFile);
				const countyOne = await session.poll();
				expectRequestCount(countyOne, 1);
				expectEmitsNothing(countyOne);

				session.setClock('2026-12-03T12:05:00Z');
				session.answerWith(recorded(exampleEnFile), exampleEnFile);
				const served = await session.manual();
				expectRequestCount(served, 0);
				expectSample(served, firstExampleId, true);

				await pollCounties(session, 2, 19, '2026-12-03T12:11:00Z', feedFile);
				expectBodiesStored(session, 20);

				session.setClock('2026-12-03T15:11:00Z');
				setCounty(session, '20');
				session.answerWith(recorded(feedFile), feedFile);
				const poll = await session.poll();
				expectRequestCount(poll, 1);
				expectEmitsNothing(poll);
				expectBodiesStored(session, 20);
				expectBodyKept(session, examplePath, true);
				expectBodyKept(session, countyOnePath, false);

				session.setClock('2026-12-03T15:21:00Z');
				setCounty(session, '21');
				session.answerWith(failing(429));
				const refused = await session.poll();
				expectRequestCount(refused, 1);
				expectApiError(refused, limiting, 'rate-limited');

				session.setClock('2026-12-03T15:22:00Z');
				session.answerWith(recorded(exampleEnFile), exampleEnFile);
				const last = await session.manual();
				expectRequestCount(last, 0);
				expectSample(last, firstExampleId, true);
			});
		},
		testTimeoutMs,
	);
});
