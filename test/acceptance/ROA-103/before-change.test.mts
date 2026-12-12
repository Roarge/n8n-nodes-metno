// Criterion 5 of ROA-103: the scenarios of criteria 1 to 4 run through the node, with MET's answers
// served by the test, and give the outcome the issue asks for. The first three fail on the node
// before the change, the fourth passes before and after it. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	alertRowInputs,
	answer429,
	answer429InBr,
	bergenFixture,
	bergenSettings,
	brMessage,
	expectApiError,
	expectErrorItem,
	expectOnlyForecastRequest,
	expectRequests,
	expectStoredItems,
	forecastRowInputs,
	limitingMessage,
	newSession,
	outputItems,
	parseInputs,
	pauseMessage,
	recordedAnswer,
	runNode,
	simplifiedBergenItems,
	type Setting,
} from './harness.mts';

const oslo: Setting[] = [
	['Detail', 'Compact'],
	['Latitude', '59.9139'],
	['Longitude', '10.7522'],
];
const trondheim: Setting[] = [
	['Detail', 'Compact'],
	['Latitude', '63.4305'],
	['Longitude', '10.3951'],
];

describe('ROA-103 criterion 5', () => {
	it('criterion 1 run through the node gives the stored body to the Bergen item and the pause message to the others', async () => {
		const session = newSession('Forecast', 'Get', '2026-12-03T21:18:29Z');
		const first = await runNode(session, [bergenSettings], [], recordedAnswer(bergenFixture));
		expectRequests(first, 1);
		expect(outputItems(first).length, 'output items of the first run').toBe(83);

		session.clock = '2026-12-03T22:00:00Z';
		const second = await runNode(session, [oslo, bergenSettings, trondheim, oslo], [], answer429());
		expectOnlyForecastRequest(second, '59.9139', '10.7522');
		const items = outputItems(second);
		expect(items.length, 'output items of the second run').toBe(86);
		expectErrorItem(items, 0, limitingMessage, 0);
		expectStoredItems(items.slice(1, 84), await simplifiedBergenItems(), 1);
		expectErrorItem(items, 84, pauseMessage('2026-12-03T22:10:00Z'), 2);
		expectErrorItem(items, 85, pauseMessage('2026-12-03T22:10:00Z'), 3);
	}, 60_000);

	it('criterion 2 run through the node gives the pause message to the second and third items of each row', async () => {
		const rows: Array<{ resource: string; operation: string; inputs: string }> = [
			{ resource: 'Forecast', operation: 'Get', inputs: forecastRowInputs },
			{ resource: 'Weather Alert', operation: 'Get Many', inputs: alertRowInputs },
		];
		for (const row of rows) {
			const session = newSession(row.resource, row.operation, '2026-12-03T12:00:00Z');
			const result = await runNode(session, parseInputs(row.inputs), [answer429()]);
			expectRequests(result, 1);
			const items = outputItems(result);
			expectErrorItem(items, 0, limitingMessage, 0);
			expectErrorItem(items, 1, pauseMessage('2026-12-03T12:10:00Z'), 1);
			expectErrorItem(items, 2, pauseMessage('2026-12-03T12:10:00Z'), 2);
		}
	}, 60_000);

	it('criterion 3 run through the node gives the pause message to the item after a 429 in br', async () => {
		const session = newSession('Forecast', 'Get', '2026-12-03T12:00:00Z');
		const bergen: Setting[] = [
			['Detail', 'Compact'],
			['Latitude', '60.3913'],
			['Longitude', '5.3221'],
		];
		const result = await runNode(session, [oslo, bergen], [answer429InBr()]);
		expectRequests(result, 1);
		const items = outputItems(result);
		expectErrorItem(items, 0, brMessage, 0);
		expectErrorItem(items, 1, pauseMessage('2026-12-03T12:10:00Z'), 1);
	}, 60_000);

	it('criterion 4 run through the node stops at the 429 without Continue On Fail', async () => {
		const session = newSession('Forecast', 'Get', '2026-12-03T12:00:00Z');
		session.continueOnFail = false;
		const result = await runNode(session, parseInputs(forecastRowInputs), [answer429()]);
		expectRequests(result, 1);
		expectApiError(result, limitingMessage);
	}, 60_000);
});
