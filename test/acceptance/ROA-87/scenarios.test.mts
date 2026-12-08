// Criterion 3 of ROA-87: every scenario of store.feature runs through the node, with MET's answers
// served by the test. Each test checks the same outcomes as its scenario, and each fails before the
// change. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	expectIfModifiedSince,
	expectItems,
	expectRaisedNothing,
	expectRequests,
	expectStoredItems,
	noContentAnswer,
	notModifiedAnswer,
	recordedAnswer,
	scenarioTimeoutMs,
	WeatherSession,
} from './harness.mts';

describe('ROA-87 criterion 3', () => {
	it(
		'a Forecast answered with a 204 at 21:50 keeps its body and Last-Modified for the 304 at 22:25',
		async () => {
			const session = new WeatherSession('Forecast');
			const first = await session.run(
				'2026-12-03T21:18:29Z',
				recordedAnswer('test/fixtures/locationforecast/lf-compact-bergen.json'),
			);
			expectRequests(first, 1);
			expectItems(first, 83);

			const empty = await session.run('2026-12-03T21:50:00Z', noContentAnswer);
			expectIfModifiedSince(empty, 'Thu, 03 Dec 2026 21:18:28 GMT');
			expectRaisedNothing(empty);
			expectItems(empty, 0);

			const revalidated = await session.run('2026-12-03T22:25:00Z', notModifiedAnswer);
			expectIfModifiedSince(revalidated, 'Thu, 03 Dec 2026 21:18:28 GMT');
			expectRaisedNothing(revalidated);
			expectStoredItems(revalidated, 83, '2026-12-03T21:18:28Z');
		},
		scenarioTimeoutMs,
	);

	it(
		'Weather Alert Get Many answered with a 204 at 21:35 keeps its Last-Modified for the request at 21:51:53',
		async () => {
			const session = new WeatherSession('Weather Alert');
			const first = await session.run(
				'2026-12-03T21:19:31Z',
				recordedAnswer('test/fixtures/metalerts/ma-current-nofilter.json'),
			);
			expectRequests(first, 1);
			expectItems(first, 31);

			const empty = await session.run('2026-12-03T21:35:00Z', noContentAnswer);
			expectIfModifiedSince(empty, 'Thu, 03 Dec 2026 21:18:33 GMT');
			expectRaisedNothing(empty);
			expectItems(empty, 0);

			const repeat = await session.run(
				'2026-12-03T21:51:53Z',
				recordedAnswer('test/fixtures/metalerts/ma-current-nofilter-ims.json'),
			);
			expectIfModifiedSince(repeat, 'Thu, 03 Dec 2026 21:18:33 GMT');
			expectItems(repeat, 37);
		},
		scenarioTimeoutMs,
	);
});
