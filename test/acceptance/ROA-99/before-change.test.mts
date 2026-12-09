// Criterion 5 of ROA-99: every scenario of br-overload.feature runs through the trigger, with MET's
// answers served by the test. Each test checks the same outcomes as its scenario, or its row of
// examples, fails before the change and passes after it. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	exampleEnFile,
	expectEmitsNothing,
	expectFailureMessage,
	expectIfModifiedSince,
	expectInputError,
	expectNewItems,
	expectNoFailure,
	expectRequestCount,
	expectRequestFor,
	expectSample,
	firstExampleId,
	inBr,
	inSession,
	noFilterFile,
	noFilterImsFile,
	recorded,
	unsupportedBr,
} from './harness.mts';

async function serverFaultToManualRun(status: number): Promise<void> {
	await inSession('Language "en"', async (session) => {
		session.setClock('2026-12-03T12:00:00Z');
		session.answerWith(inBr(status));
		const fault = await session.manual();
		expectIfModifiedSince(fault, undefined);
		expectFailureMessage(fault, unsupportedBr);

		session.setClock('2026-12-03T12:00:30Z');
		session.answerWith(recorded(exampleEnFile), exampleEnFile);
		const held = await session.manual();
		expectRequestCount(held, 0);
		expectInputError(held, 'MET Norway allows this request again at 2026-12-03T12:01:00Z');

		session.setClock('2026-12-03T12:01:01Z');
		const after = await session.manual();
		expectIfModifiedSince(after, undefined);
		expectSample(after, firstExampleId);
	});
}

describe('ROA-99 criterion 5', () => {
	it('a 502 in br to a manual run refuses the manual run 30 seconds later and allows the one after 60 seconds', async () => {
		await serverFaultToManualRun(502);
	});

	it('a 503 in br to a manual run refuses the manual run 30 seconds later and allows the one after 60 seconds', async () => {
		await serverFaultToManualRun(503);
	});

	it('a 504 in br to a manual run refuses the manual run 30 seconds later and allows the one after 60 seconds', async () => {
		await serverFaultToManualRun(504);
	});

	it('a 502 in br to a manual run keeps the stored sample and serves it from the store for 60 seconds', async () => {
		await inSession('Language "en"', async (session) => {
			session.setClock('2026-12-03T21:50:53Z');
			session.answerWith(recorded(exampleEnFile), exampleEnFile);
			const first = await session.manual();
			expectRequestCount(first, 1);
			expectSample(first, firstExampleId);

			session.setClock('2026-12-03T22:05:00Z');
			session.answerWith(inBr(502));
			const fault = await session.manual();
			expectIfModifiedSince(fault, 'Thu, 03 Dec 2026 21:50:52 GMT');
			expectFailureMessage(fault, unsupportedBr);

			session.setClock('2026-12-03T22:05:30Z');
			session.answerWith(recorded(exampleEnFile), exampleEnFile);
			const held = await session.manual();
			expectRequestCount(held, 0);
			expectSample(held, firstExampleId, true);

			session.setClock('2026-12-03T22:06:01Z');
			const after = await session.manual();
			expectIfModifiedSince(after, 'Thu, 03 Dec 2026 21:50:52 GMT');
			expectSample(after, firstExampleId, false);
		});
	});

	it('a 429 in br to a poll refuses a manual run with no stored sample until 10 minutes later', async () => {
		await inSession('Language "en"', async (session) => {
			session.setClock('2026-12-03T12:00:00Z');
			session.answerWith(inBr(429));
			const limited = await session.poll();
			expectRequestCount(limited, 1);
			expectFailureMessage(limited, unsupportedBr);

			session.setClock('2026-12-03T12:05:00Z');
			session.answerWith(recorded(exampleEnFile), exampleEnFile);
			const paused = await session.manual();
			expectRequestCount(paused, 0);
			expectInputError(paused, 'Requests to MET Norway are paused until 2026-12-03T12:10:00Z');

			session.setClock('2026-12-03T12:10:01Z');
			const after = await session.manual();
			expectIfModifiedSince(after, undefined);
			expectSample(after, firstExampleId);
		});
	});

	it('a 429 in br to a poll makes a manual run with a stored sample return it from the store', async () => {
		await inSession('Language "en"', async (session) => {
			session.setClock('2026-12-03T21:50:53Z');
			session.answerWith(recorded(exampleEnFile), exampleEnFile);
			expectRequestCount(await session.manual(), 1);

			session.setClock('2026-12-03T22:05:00Z');
			session.answerWith(inBr(429));
			const limited = await session.poll();
			expectRequestCount(limited, 1);
			expectFailureMessage(limited, unsupportedBr);

			session.setClock('2026-12-03T22:07:00Z');
			session.answerWith(recorded(exampleEnFile), exampleEnFile);
			const paused = await session.manual();
			expectRequestCount(paused, 0);
			expectSample(paused, firstExampleId, true);
		});
	});

	it('a 429 in br to a manual run holds back the next poll until 10 minutes later', async () => {
		await inSession('Language "no"', async (session) => {
			await session.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);

			session.setClock('2026-12-03T21:35:00Z');
			session.answerWith(inBr(429));
			const limited = await session.manual();
			expectRequestFor(limited, '/metalerts/2.0/example.json?lang=no');
			expectFailureMessage(limited, unsupportedBr);

			session.setClock('2026-12-03T21:40:00Z');
			session.answerWith(recorded(noFilterImsFile), noFilterImsFile);
			const paused = await session.poll();
			expectRequestCount(paused, 0);
			expectNoFailure(paused);
			expectEmitsNothing(paused);

			session.setClock('2026-12-03T21:45:01Z');
			const after = await session.poll();
			expectIfModifiedSince(after, 'Thu, 03 Dec 2026 21:18:33 GMT');
			expectNewItems(after, 24, noFilterImsFile, noFilterFile);
		});
	});
});
