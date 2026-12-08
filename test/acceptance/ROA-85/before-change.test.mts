// Criterion 4 of ROA-85: every scenario of limits.feature runs through the node, with MET's
// answers served by the test. Each test checks the same outcomes as its scenario, fails before the
// change and passes after it. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	alertSettings,
	expectFromStore,
	expectInputError,
	expectNoRequest,
	expectOneConditionalRequest,
	expectRequests,
	forecastSettings,
	largeAnswer,
	lastModified,
	latitudes,
	legacyStaticData,
	notModifiedAnswer,
	ordinaryAnswer,
	recordedAnswer,
	Session,
} from './harness.mts';

// Real time a test may take. A run of 199 items does real work for each.
const testTimeoutMs = 60_000;
const alertId = '2.49.0.1.578.0.261203220000.0847_1_0';

function forecastItems(count: number, first: string, last: string, step: string) {
	return latitudes(count, first, last, step).map((latitude) => forecastSettings(latitude));
}

describe('ROA-85 criterion 4', () => {
	it(
		'after a 304 the body of Latitude 60.01 stays and the body of Latitude 60.02 used at 12:01 goes',
		async () => {
			const session = new Session();
			await session.setUp([forecastSettings('60.01')], '2026-12-03T11:00:00Z', ordinaryAnswer);
			await session.setUp([forecastSettings('60.02')], '2026-12-03T12:01:00Z', ordinaryAnswer);
			await session.setUp(forecastItems(18, '60.03', '60.20', '0.01'), '2026-12-03T12:02:00Z', ordinaryAnswer);
			expect(session.requestCount(), 'requests sent in the scenario').toBe(20);
			expect((await session.storedBodies()).length, 'bodies in the store').toBe(20);

			const revalidated = await session.run([forecastSettings('60.01')], '2026-12-03T12:05:00Z', notModifiedAnswer);
			expectOneConditionalRequest(revalidated, lastModified);
			expectFromStore(revalidated);

			expectRequests(await session.run([forecastSettings('60.21')], '2026-12-03T12:06:00Z', ordinaryAnswer), 1);

			const kept = await session.run([forecastSettings('60.01')], '2026-12-03T12:07:00Z', ordinaryAnswer);
			expectNoRequest(kept);
			expectFromStore(kept);

			const dropped = await session.run([forecastSettings('60.02')], '2026-12-03T12:07:10Z', ordinaryAnswer);
			expectNoRequest(dropped);
			expectInputError(dropped, 'MET Norway allows this request again at 2026-12-03T12:31:00Z');
		},
		testTimeoutMs,
	);

	it(
		'the 201st URL removes an entry without a body and keeps the older entry of Latitude 60.001 with its body',
		async () => {
			const session = new Session();
			await session.setUp([forecastSettings('60.001')], '2026-12-03T12:00:00Z', ordinaryAnswer);
			await session.setUp(forecastItems(199, '60.002', '60.200', '0.001'), '2026-12-03T12:00:01Z', largeAnswer(600_000));
			expect(session.requestCount(), 'requests sent in the scenario').toBe(200);

			expectRequests(await session.run([forecastSettings('60.201')], '2026-12-03T12:05:00Z', largeAnswer(600_000)), 1);

			const kept = await session.run([forecastSettings('60.001')], '2026-12-03T12:10:00Z', ordinaryAnswer);
			expectNoRequest(kept);
			expectFromStore(kept);
		},
		testTimeoutMs,
	);

	it(
		'the stored CAP file and the timing of Latitude 60.002 outlive 200 newer URLs while the timing of Latitude 60.001 goes',
		async () => {
			const session = new Session();
			const cap = await session.setUp([alertSettings(alertId)], '2026-12-03T12:00:00Z', recordedAnswer('ma-cap-first-alert'));
			expectRequests(cap, 1);
			await session.setUp([forecastSettings('60.001')], '2026-12-03T12:01:00Z', ordinaryAnswer);
			await session.setUp([forecastSettings('60.002')], '2026-12-03T12:01:01Z', ordinaryAnswer);
			await session.setUp(forecastItems(198, '60.003', '60.200', '0.001'), '2026-12-03T12:01:02Z', ordinaryAnswer);
			expect(session.requestCount(), 'requests sent in the scenario').toBe(201);

			const capAgain = await session.run([alertSettings(alertId)], '2026-12-03T12:10:00Z', ordinaryAnswer);
			expectNoRequest(capAgain);
			expectFromStore(capAgain);

			const timed = await session.run([forecastSettings('60.002')], '2026-12-03T12:10:05Z', ordinaryAnswer);
			expectNoRequest(timed);
			expectInputError(timed, 'MET Norway allows this request again at 2026-12-03T12:31:01Z');

			expectRequests(await session.run([forecastSettings('60.001')], '2026-12-03T12:10:10Z', ordinaryAnswer), 1);
		},
		testTimeoutMs,
	);

	it(
		'entries stored without bodyBytes and usedAt count towards 1,000,000 bytes and the one received first goes',
		async () => {
			const session = new Session(legacyStaticData());
			expectRequests(await session.run([forecastSettings('60.04')], '2026-12-03T12:03:00Z', largeAnswer(300_000)), 1);

			const dropped = await session.run([forecastSettings('60.01')], '2026-12-03T12:04:00Z', ordinaryAnswer);
			expectNoRequest(dropped);
			expectInputError(dropped, 'MET Norway allows this request again at 2026-12-03T12:30:00Z');

			const kept = await session.run([forecastSettings('60.02')], '2026-12-03T12:04:10Z', ordinaryAnswer);
			expectNoRequest(kept);
			expectFromStore(kept);
		},
		testTimeoutMs,
	);
});
