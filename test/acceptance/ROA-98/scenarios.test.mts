// Criterion 3 of ROA-98: both scenarios of cap-timing.feature run through the node, with MET's
// answers served by the test. Each test checks the same outcomes as its scenario, and each fails
// before the change. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	AlertGetSession,
	expectAllSucceeded,
	expectInputError,
	expectNextAllowedAt,
	expectNoBodyFor,
	expectOneEntry,
	expectOneItemFromStore,
	expectOneRequestWithoutIfModifiedSince,
	expectRequests,
	firstId,
	firstUrl,
	recordedAnswer,
	scenarioTimeoutMs,
	storedBodies,
	twentyIds,
} from './harness.mts';

const capAnswer = recordedAnswer('ma-cap-first-alert');

describe('ROA-98 criterion 3', () => {
	it(
		'a CAP file received at 21:51:00 with Expires 21:58:12 may be asked for again at 21:58:12',
		async () => {
			const session = new AlertGetSession();
			const run = await session.run([firstId], '2026-12-03T21:51:00Z', capAnswer);
			expectRequests(run, 1);
			expectNextAllowedAt(expectOneEntry(session, firstUrl), '2026-12-03T21:58:12Z');
		},
		scenarioTimeoutMs,
	);

	it(
		'a CAP file whose body left the store is refused until 21:58:12 and asked for again at 21:59:00',
		async () => {
			const session = new AlertGetSession();
			await session.run([firstId], '2026-12-03T21:51:00Z', capAnswer);
			await session.run(twentyIds, '2026-12-03T21:52:00Z', capAnswer);
			expectAllSucceeded(session);
			expect(session.requestsSent(), 'requests sent').toBe(21);
			expect(storedBodies(session), 'bodies in the store').toBe(20);
			expectNoBodyFor(session, firstUrl);

			const refused = await session.run([firstId], '2026-12-03T21:57:00Z', capAnswer);
			expectRequests(refused, 0);
			expectInputError(refused, 'MET Norway allows this request again at 2026-12-03T21:58:12Z');

			const again = await session.run([firstId], '2026-12-03T21:59:00Z', capAnswer);
			expectOneRequestWithoutIfModifiedSince(again);
			expectOneItemFromStore(again, false);
		},
		scenarioTimeoutMs,
	);
});
