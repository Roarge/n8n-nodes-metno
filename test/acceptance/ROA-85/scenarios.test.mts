// Criterion 4 of ROA-85: every scenario of limits.feature runs through the node, with MET's answers
// served by the test. Each test checks the same outcomes as its scenario, and each fails before the
// change. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	alertSettings,
	expectAllSucceeded,
	expectFromStore,
	expectIfModifiedSince,
	expectInputError,
	expectRequests,
	forecastItems,
	forecastSettings,
	largeAnswer,
	notModifiedAnswer,
	outputItems,
	preLimitsStaticData,
	preLimitsTable,
	recordedAnswer,
	scenarioTimeoutMs,
	WeatherSession,
} from './harness.mts';

const alertId = '2.49.0.1.578.0.261203220000.0847_1_0';

describe('ROA-85 criterion 4', () => {
	it(
		'the body of Latitude 60.01 revalidated by a 304 at 12:05 stays and the body of Latitude 60.02 goes',
		async () => {
			const session = new WeatherSession();
			await session.run([forecastSettings('60.01')], '2026-12-03T11:00:00Z');
			await session.run([forecastSettings('60.02')], '2026-12-03T12:01:00Z');
			await session.run(forecastItems(18, '60.03', '60.20', '0.01'), '2026-12-03T12:02:00Z');
			expectAllSucceeded(session);
			expect(session.requestsSent(), 'requests sent').toBe(20);
			expect((await session.storedBodies()).length, 'bodies in the store').toBe(20);

			const revalidated = await session.run([forecastSettings('60.01')], '2026-12-03T12:05:00Z', notModifiedAnswer);
			expectIfModifiedSince(revalidated, 'Thu, 03 Dec 2026 10:50:00 GMT');
			expectFromStore(revalidated);

			expectRequests(await session.run([forecastSettings('60.21')], '2026-12-03T12:06:00Z'), 1);

			const served = await session.run([forecastSettings('60.01')], '2026-12-03T12:07:00Z');
			expectRequests(served, 0);
			expectFromStore(served);

			const refused = await session.run([forecastSettings('60.02')], '2026-12-03T12:07:10Z');
			expectRequests(refused, 0);
			expectInputError(refused, 'MET Norway allows this request again at 2026-12-03T12:31:00Z');
		},
		scenarioTimeoutMs,
	);

	it(
		'the entry of Latitude 60.001 with its body outlives 200 newer URLs whose bodies were not kept',
		async () => {
			const session = new WeatherSession();
			await session.run([forecastSettings('60.001')], '2026-12-03T12:00:00Z');
			await session.run(forecastItems(199, '60.002', '60.200', '0.001'), '2026-12-03T12:00:01Z', largeAnswer(600_000));
			expectAllSucceeded(session);
			expect(session.requestsSent(), 'requests sent').toBe(200);

			expectRequests(await session.run([forecastSettings('60.201')], '2026-12-03T12:05:00Z', largeAnswer(600_000)), 1);

			const served = await session.run([forecastSettings('60.001')], '2026-12-03T12:10:00Z');
			expectRequests(served, 0);
			expectFromStore(served);
		},
		scenarioTimeoutMs,
	);

	it(
		'the stored CAP file outlives 200 newer Forecast URLs and Latitude 60.001 loses its timing',
		async () => {
			const session = new WeatherSession();
			const cap = await session.run([alertSettings(alertId)], '2026-12-03T12:00:00Z', recordedAnswer('ma-cap-first-alert'));
			expectRequests(cap, 1);
			outputItems(cap);
			await session.run([forecastSettings('60.001')], '2026-12-03T12:01:00Z');
			await session.run([forecastSettings('60.002')], '2026-12-03T12:01:01Z');
			await session.run(forecastItems(198, '60.003', '60.200', '0.001'), '2026-12-03T12:01:02Z');
			expectAllSucceeded(session);
			expect(session.requestsSent(), 'requests sent').toBe(201);

			const served = await session.run([alertSettings(alertId)], '2026-12-03T12:10:00Z');
			expectRequests(served, 0);
			expectFromStore(served);

			const refused = await session.run([forecastSettings('60.002')], '2026-12-03T12:10:05Z');
			expectRequests(refused, 0);
			expectInputError(refused, 'MET Norway allows this request again at 2026-12-03T12:31:01Z');

			expectRequests(await session.run([forecastSettings('60.001')], '2026-12-03T12:10:10Z'), 1);
		},
		scenarioTimeoutMs,
	);

	it(
		'the entries stored before the limits count towards 1,000,000 bytes and the one received first goes',
		async () => {
			const session = new WeatherSession();
			session.staticData = preLimitsStaticData(preLimitsTable, 300_000);

			expectRequests(await session.run([forecastSettings('60.04')], '2026-12-03T12:03:00Z', largeAnswer(300_000)), 1);

			const refused = await session.run([forecastSettings('60.01')], '2026-12-03T12:04:00Z');
			expectRequests(refused, 0);
			expectInputError(refused, 'MET Norway allows this request again at 2026-12-03T12:30:00Z');

			const served = await session.run([forecastSettings('60.02')], '2026-12-03T12:04:10Z');
			expectRequests(served, 0);
			expectFromStore(served);
		},
		scenarioTimeoutMs,
	);
});
