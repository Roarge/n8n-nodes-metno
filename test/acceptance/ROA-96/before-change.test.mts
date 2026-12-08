// Criterion 2 of ROA-96: the scenario of sample.feature runs through the trigger, with MET's answers
// served by the test. The test checks the same outcomes as the scenario, fails before the change and
// passes after it. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	county99File,
	exampleEnFile,
	examplePath,
	expectBodiesStored,
	expectBodyKept,
	expectIfModifiedSince,
	expectRequestCount,
	expectSample,
	firstExampleId,
	inSession,
	notModifiedOr,
	recorded,
} from './harness.mts';

describe('ROA-96 criterion 2', () => {
	it('a manual run asks for the example without If-Modified-Since once its stored body has been removed, and returns the sample', async () => {
		await inSession('Language "en"', async (session) => {
			session.setClock('2026-12-03T12:00:00Z');
			session.answerWith(recorded(exampleEnFile));
			const first = await session.manual();
			expectRequestCount(first, 1);
			expectSample(first, firstExampleId);

			await session.pollEveryCounty('2026-12-03T12:10:00Z', county99File);
			expectBodiesStored(session, 20);
			expectBodyKept(session, examplePath, false);
			expectBodyKept(session, '/metalerts/2.0/current.json?county=01&lang=en', true);

			session.setClock('2026-12-03T15:40:00Z');
			session.answerWith(notModifiedOr(exampleEnFile));
			const full = await session.manual();
			expectIfModifiedSince(full, undefined);
			expectSample(full, firstExampleId, false);
			expectBodyKept(session, examplePath, true);

			session.setClock('2026-12-03T15:45:00Z');
			const kept = await session.manual();
			expectRequestCount(kept, 0);
			expectSample(kept, firstExampleId, true);

			session.setClock('2026-12-03T15:51:00Z');
			const revalidated = await session.manual();
			expectIfModifiedSince(revalidated, 'Thu, 03 Dec 2026 21:50:52 GMT');
			expectSample(revalidated, firstExampleId, true);
		});
	}, 60_000);
});
