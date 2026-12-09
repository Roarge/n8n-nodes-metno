// Criterion 6 of ROA-89: every scenario of next-allowed.feature runs through the node or the trigger,
// with MET's answers served by the test. Each test checks the same outcomes as its scenario, and
// each fails before the change. See README.md in this directory.

import { afterEach, describe, it } from 'vitest';
import {
	bergenFile,
	exampleEnFile,
	expectIfModifiedSince,
	expectInputError,
	expectItems,
	expectNewItems,
	expectNoItem,
	expectRaisedNothing,
	expectRequestCount,
	expectSampleItem,
	expectStoredItems,
	firstExampleId,
	noFilterFile,
	noFilterImsFile,
	Roa89Scenario,
	scenarioTimeoutMs,
} from './harness.mts';

const forecastLastModified = 'Thu, 03 Dec 2026 21:18:28 GMT';
const feedLastModified = 'Thu, 03 Dec 2026 21:18:33 GMT';
const exampleLastModified = 'Thu, 03 Dec 2026 21:50:52 GMT';

let scenario: Roa89Scenario | undefined;

function begin(): Roa89Scenario {
	scenario = new Roa89Scenario();
	return scenario;
}

afterEach(() => {
	scenario?.end();
	scenario = undefined;
});

describe('ROA-89 criterion 6', () => {
	it(
		'a Forecast answered with a 204 at 21:50 sends nothing at 22:00 and asks again at 22:25',
		async () => {
			const s = begin();
			s.useNode('Forecast');
			s.setClock('2026-12-03T21:18:29Z');
			s.answerRecorded(bergenFile);
			const first = await s.runNode();
			expectRequestCount(first, 1);
			expectItems(first, 83);

			s.setClock('2026-12-03T21:50:00Z');
			s.answerDescribed('a 204');
			const empty = await s.runNode();
			expectIfModifiedSince(empty, forecastLastModified);
			expectItems(empty, 0);

			s.setClock('2026-12-03T22:00:00Z');
			const held = await s.runNode();
			expectRequestCount(held, 0);
			expectStoredItems(held, 83, '2026-12-03T21:18:28Z');

			s.setClock('2026-12-03T22:25:00Z');
			s.answerDescribed('a 304');
			const revalidated = await s.runNode();
			expectIfModifiedSince(revalidated, forecastLastModified);
			expectStoredItems(revalidated, 83, '2026-12-03T21:18:28Z');
		},
		scenarioTimeoutMs,
	);

	it(
		'Weather Alert Get Many answered with a 204 that expires at 21:55 sends nothing at 21:47 and asks again at 21:56',
		async () => {
			const s = begin();
			s.useNode('Weather Alert');
			s.setClock('2026-12-03T21:19:31Z');
			s.answerRecorded(noFilterFile);
			const first = await s.runNode();
			expectRequestCount(first, 1);
			expectItems(first, 31);

			s.setClock('2026-12-03T21:35:00Z');
			s.answerDescribed('a 204 that expires in 20 minutes');
			const empty = await s.runNode();
			expectIfModifiedSince(empty, feedLastModified);
			expectItems(empty, 0);

			s.setClock('2026-12-03T21:47:00Z');
			const held = await s.runNode();
			expectRequestCount(held, 0);
			expectStoredItems(held, 31);

			s.setClock('2026-12-03T21:56:00Z');
			s.answerRecorded(noFilterImsFile);
			const repeat = await s.runNode();
			expectIfModifiedSince(repeat, feedLastModified);
			expectItems(repeat, 37);
		},
		scenarioTimeoutMs,
	);

	it(
		'a first Forecast request answered with a 204 at 12:00 refuses the run at 12:10 until 12:30',
		async () => {
			const s = begin();
			s.useNode('Forecast');
			s.setClock('2026-12-03T12:00:00Z');
			s.answerDescribed('a 204 that expires in 1 minute');
			const empty = await s.runNode();
			expectIfModifiedSince(empty, undefined);
			expectItems(empty, 0);

			s.setClock('2026-12-03T12:10:00Z');
			const refused = await s.runNode();
			expectRequestCount(refused, 0);
			expectInputError(refused, 'MET Norway allows this request again at 2026-12-03T12:30:00Z');

			s.setClock('2026-12-03T12:31:00Z');
			s.answerDescribed('a 204');
			const again = await s.runNode();
			expectIfModifiedSince(again, undefined);
			expectItems(again, 0);
		},
		scenarioTimeoutMs,
	);

	it(
		'a poll answered with a 204 that expires at 21:55 sends nothing at 21:47 and asks again at 21:56',
		async () => {
			const s = begin();
			s.useTrigger('Language "no" and Include Alerts Active at Start off');
			await s.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);

			s.setClock('2026-12-03T21:35:00Z');
			s.answerDescribed('a 204 that expires in 20 minutes');
			const empty = await s.poll();
			expectIfModifiedSince(empty, feedLastModified);
			expectRaisedNothing(empty);
			expectNoItem(empty);

			s.setClock('2026-12-03T21:47:00Z');
			const held = await s.poll();
			expectRequestCount(held, 0);
			expectRaisedNothing(held);
			expectNoItem(held);

			s.setClock('2026-12-03T21:56:00Z');
			s.answerRecorded(noFilterImsFile);
			const repeat = await s.poll();
			expectIfModifiedSince(repeat, feedLastModified);
			expectNewItems(repeat, 24, noFilterImsFile, noFilterFile);
		},
		scenarioTimeoutMs,
	);

	it(
		'a first poll answered with a 204 that expires at 12:20 sends nothing at 12:12 and asks again at 12:21',
		async () => {
			const s = begin();
			s.useTrigger('Language "no" and Include Alerts Active at Start off');
			s.setClock('2026-12-03T12:00:00Z');
			s.answerDescribed('a 204 that expires in 20 minutes');
			const empty = await s.poll();
			expectIfModifiedSince(empty, undefined);
			expectRaisedNothing(empty);
			expectNoItem(empty);

			s.setClock('2026-12-03T12:12:00Z');
			const held = await s.poll();
			expectRequestCount(held, 0);
			expectRaisedNothing(held);
			expectNoItem(held);

			s.setClock('2026-12-03T12:21:00Z');
			s.answerRecorded(noFilterFile);
			const first = await s.poll();
			expectIfModifiedSince(first, undefined);
			expectRaisedNothing(first);
			expectNoItem(first);
		},
		scenarioTimeoutMs,
	);

	it(
		'a manual run answered with a 204 at 22:05 returns the stored sample at 22:10 without a request',
		async () => {
			const s = begin();
			s.useTrigger('Language "en"');
			s.setClock('2026-12-03T21:50:53Z');
			s.answerRecorded(exampleEnFile);
			const first = await s.manual();
			expectRequestCount(first, 1);
			expectSampleItem(first, firstExampleId, false);

			s.setClock('2026-12-03T22:05:00Z');
			s.answerDescribed('a 204');
			const empty = await s.manual();
			expectIfModifiedSince(empty, exampleLastModified);
			expectRaisedNothing(empty);
			expectNoItem(empty);

			s.setClock('2026-12-03T22:10:00Z');
			const held = await s.manual();
			expectRequestCount(held, 0);
			expectSampleItem(held, firstExampleId, true);
		},
		scenarioTimeoutMs,
	);

	it(
		'a first manual run answered with a 204 at 12:00 refuses the run at 12:05 until 12:10',
		async () => {
			const s = begin();
			s.useTrigger('Language "en"');
			s.setClock('2026-12-03T12:00:00Z');
			s.answerDescribed('a 204');
			const empty = await s.manual();
			expectIfModifiedSince(empty, undefined);
			expectRaisedNothing(empty);
			expectNoItem(empty);

			s.setClock('2026-12-03T12:05:00Z');
			const refused = await s.manual();
			expectRequestCount(refused, 0);
			expectInputError(refused, 'MET Norway allows this request again at 2026-12-03T12:10:00Z');

			s.setClock('2026-12-03T12:11:00Z');
			s.answerRecorded(exampleEnFile);
			const later = await s.manual();
			expectIfModifiedSince(later, undefined);
			expectSampleItem(later, firstExampleId, false);
		},
		scenarioTimeoutMs,
	);
});
