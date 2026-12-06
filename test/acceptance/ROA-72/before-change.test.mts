// Criterion 3 of ROA-72: each scenario of criteria 1 and 2 runs through the node, with MET's
// answers served by the test, and gives the outcome the issue asks for, which the node before the
// change does not give. See README.md in this directory.

import { afterEach, describe, expect, it } from 'vitest';
import {
	addNode,
	answerRequest,
	closeSession,
	emptyEncodedAnswer,
	entryFor,
	expectFinished,
	expectIsoInstant,
	expectNoFailure,
	expectOneRequestWithIfModifiedSince,
	expectStoredInstant,
	finishRun,
	itemSource,
	landOverviewUrl,
	newSession,
	onlyItem,
	outputItems,
	parsedFixture,
	recordedAnswer,
	recordedEmptyAnswer,
	setClock,
	startRun,
	type Session,
} from './harness.mts';

const sessions: Session[] = [];

function session(): Session {
	const made = newSession();
	sessions.push(made);
	return made;
}

afterEach(async () => {
	for (const made of sessions.splice(0)) {
		await closeSession(made);
	}
});

describe('ROA-72 criterion 3', () => {
	it('the recorded 304 for Land Overview with content-encoding gzip revalidates the stored body', async () => {
		const workflow = session();
		const node = addNode(workflow, 'MET Norway Weather', {
			Resource: 'Text Forecast',
			'Forecast Type': 'Land Overview',
			Output: 'Raw',
		});

		setClock(workflow, '2026-12-03T21:51:27Z');
		const first = await startRun(workflow, node);
		await answerRequest(first, recordedAnswer('test/fixtures/textforecast/tf-landoverview.json'));
		expectFinished(first);

		setClock(workflow, '2026-12-03T22:40:58Z');
		const repeat = await startRun(workflow, node);
		expectOneRequestWithIfModifiedSince(repeat, 'Thu, 03 Dec 2026 21:09:08 GMT');
		const notModified = recordedEmptyAnswer('test/fixtures/textforecast/tf-landoverview-ims.meta.json');
		expect(notModified.statusCode, 'the recorded status').toBe(304);
		expect(notModified.headers['content-encoding'], 'the recorded content-encoding').toBe('gzip');
		await answerRequest(repeat, notModified);

		expect(onlyItem(repeat).data, 'the data of the item').toStrictEqual(
			parsedFixture('test/fixtures/textforecast/tf-landoverview.json'),
		);
		const source = itemSource(repeat);
		expect(source.fromStore, 'source.fromStore').toBe(true);
		expectIsoInstant(source.fetchedAt, '2026-12-03T21:51:27Z', 'source.fetchedAt');
		expectIsoInstant(source.revalidatedAt, '2026-12-03T22:40:58Z', 'source.revalidatedAt');
		expect(source.lastModified, 'source.lastModified').toBe('2026-12-03T21:09:08Z');
		const entry = await entryFor(node, landOverviewUrl);
		expectStoredInstant(entry.nextAllowedAt, '2026-12-03T22:46:42Z', 'the next allowed time');
	}, 60_000);

	it('an empty Weather Alert body with content-encoding gzip or deflate gives no items and does not fail', async () => {
		for (const encoding of ['gzip', 'deflate']) {
			const workflow = session();
			const node = addNode(workflow, 'MET Norway Weather', {
				Resource: 'Weather Alert',
				Operation: 'Get Many',
				Language: 'en',
				'Geographic Domain': 'marine',
				Output: 'Simplified',
			});
			workflow.preset = emptyEncodedAnswer('application/json', encoding);
			const run = await startRun(workflow, node);
			await finishRun(run);
			expect(outputItems(run).length, `number of output items with content-encoding ${encoding}`).toBe(0);
			expectNoFailure(run);
		}
	}, 60_000);
});
