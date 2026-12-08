// Criterion 6 of ROA-79: every scenario of feeds.feature runs through the trigger, with MET's
// answers served by the test. Each test checks the same outcomes as its scenario, fails before the
// change and passes after it. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	described,
	englishFile,
	currentAddress,
	expectAddressAndQuery,
	expectEmittedCount,
	expectIdsOf,
	expectIfModifiedSince,
	expectNewItems,
	expectNothing,
	expectRequestCount,
	marineFile,
	noFilterFile,
	noFilterImsFile,
	recorded,
	recordedWithStatus,
	TriggerSession,
} from './harness.mts';

const json = 'application/json;charset=UTF-8';

async function inSession(settings: string, body: (session: TriggerSession) => Promise<void>): Promise<void> {
	const session = new TriggerSession(settings);
	try {
		await body(session);
	} finally {
		session.end();
	}
}

// The Given steps shared by scenarios 1 and 2: the marine feed first, then Geographic Domain Any.
async function marineThenAny(session: TriggerSession): Promise<void> {
	await session.earlierPoll('2026-12-03T21:19:39Z', marineFile);
	session.change('Geographic Domain', 'Any');
	session.setClock('2026-12-03T21:50:44Z');
	session.answerWith(recorded(englishFile), englishFile);
}

describe('ROA-79 criterion 6', () => {
	it('scenario 1 sends lang=en to current.json with no If-Modified-Since after the marine feed', async () => {
		await inSession(
			'Language "en", Geographic Domain "Marine" and Include Alerts Active at Start off',
			async (session) => {
				await marineThenAny(session);
				const run = await session.poll();
				expectAddressAndQuery(run, currentAddress, 'lang=en');
				expectIfModifiedSince(run, undefined);
			},
		);
	});

	it('scenario 2 with Include Alerts Active at Start off emits nothing for the first poll of the wider feed', async () => {
		await inSession(
			'Language "en", Geographic Domain "Marine" and Include Alerts Active at Start off',
			async (session) => {
				await marineThenAny(session);
				const run = await session.poll();
				expectEmittedCount(run, 0);
				expectNothing(run);
			},
		);
	});

	it('scenario 2 with Include Alerts Active at Start on emits all 37 alerts of the wider feed', async () => {
		await inSession(
			'Language "en", Geographic Domain "Marine" and Include Alerts Active at Start on',
			async (session) => {
				await marineThenAny(session);
				const run = await session.poll();
				expectEmittedCount(run, 37);
				expectIdsOf(run, englishFile);
			},
		);
	});

	it('scenario 3 sends the marine Last-Modified back to the marine feed and emits nothing', async () => {
		await inSession(
			'Language "en", Geographic Domain "Marine" and Include Alerts Active at Start off',
			async (session) => {
				await session.earlierPoll('2026-12-03T21:19:39Z', marineFile);
				session.change('Geographic Domain', 'Any');
				await session.earlierPoll('2026-12-03T21:50:44Z', englishFile);
				session.change('Geographic Domain', 'Marine');
				session.setClock('2026-12-03T22:01:00Z');
				session.answerWith(
					described(200, json, [['Last-Modified', 'Thu, 03 Dec 2026 22:01:00 GMT']], marineFile),
					marineFile,
				);
				const run = await session.poll();
				expectAddressAndQuery(run, undefined, 'geographicDomain=marine and lang=en');
				expectIfModifiedSince(run, 'Thu, 03 Dec 2026 21:19:39 GMT');
				expectNothing(run);
			},
		);
	});

	it('scenario 4 sends no request before the Expires of the answer and a conditional one after it', async () => {
		await inSession('Language "en" and Geographic Domain "Marine"', async (session) => {
			session.setClock('2026-12-03T21:19:39Z');
			session.answerWith(
				described(
					200,
					json,
					[
						['Date', 'Thu, 03 Dec 2026 21:19:39 GMT'],
						['Expires', 'Thu, 03 Dec 2026 21:49:39 GMT'],
						['Last-Modified', 'Thu, 03 Dec 2026 21:19:39 GMT'],
					],
					marineFile,
				),
				marineFile,
			);
			expectRequestCount(await session.poll(), 1);
			session.setClock('2026-12-03T21:30:00Z');
			const early = await session.poll();
			expectRequestCount(early, 0);
			expectNothing(early);
			session.setClock('2026-12-03T21:49:40Z');
			expectIfModifiedSince(await session.poll(), 'Thu, 03 Dec 2026 21:19:39 GMT');
		});
	});

	it('scenario 5 sends no If-Modified-Since after a 203 and emits the 24 new alerts', async () => {
		await inSession('Language "no" and Include Alerts Active at Start off', async (session) => {
			session.setClock('2026-12-03T21:19:31Z');
			session.answerWith(recordedWithStatus(noFilterFile, 203, 'Thu, 03 Dec 2026 21:18:33 GMT'), noFilterFile);
			expectRequestCount(await session.poll(), 1);
			session.setClock('2026-12-03T21:51:53Z');
			session.answerWith(recorded(noFilterImsFile), noFilterImsFile);
			const run = await session.poll();
			expectIfModifiedSince(run, undefined);
			expectNewItems(run, 24, noFilterImsFile, noFilterFile);
		});
	});
});
