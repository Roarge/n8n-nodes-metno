// Criterion 4 of ROA-83: every scenario of source.feature runs through the trigger, with MET's
// answers served by the test. Each test checks the same outcomes as its scenario, and each fails
// before the change. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	exampleEnFile,
	expectItemsIn,
	expectItemsNotIn,
	expectRequestCount,
	expectSample,
	expectSource,
	expectSources,
	noFilterFile,
	noFilterImsFile,
	recorded,
	recordedWithStatus,
	TriggerSession,
} from './harness.mts';

async function inSession(settings: string, body: (session: TriggerSession) => Promise<void>): Promise<void> {
	const session = new TriggerSession(settings);
	try {
		await body(session);
	} finally {
		session.end();
	}
}

describe('ROA-83 criterion 4', () => {
	it('the first poll emits the 31 alerts in force, each with the source of the answer at 21:19:31', async () => {
		await inSession('Language "no" and Include Alerts Active at Start on', async (session) => {
			session.setClock('2026-12-03T21:19:31Z');
			session.answerWith(recorded(noFilterFile));
			const run = await session.poll();
			expectRequestCount(run, 1);
			const found = expectItemsIn(run, 31, noFilterFile);
			expectSources(found, {
				at: '2026-12-03T21:19:31Z',
				expires: '2026-12-03T21:20:05Z',
				lastModified: '2026-12-03T21:18:33Z',
				warning: false,
			});
		});
	});

	it('a later poll emits the 24 new alerts, each with the source of the answer at 21:51:53', async () => {
		await inSession('Language "no" and Include Alerts Active at Start off', async (session) => {
			await session.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);
			session.setClock('2026-12-03T21:51:53Z');
			session.answerWith(recorded(noFilterImsFile));
			const run = await session.poll();
			expectRequestCount(run, 1);
			const found = expectItemsNotIn(run, 24, noFilterImsFile, noFilterFile);
			expectSources(found, {
				at: '2026-12-03T21:51:53Z',
				expires: '2026-12-03T21:53:01Z',
				lastModified: '2026-12-03T21:51:27Z',
				warning: false,
			});
		});
	});

	it('a poll answered with 203 emits the 31 alerts, each with the source and the warning', async () => {
		await inSession('Language "no" and Include Alerts Active at Start on', async (session) => {
			session.setClock('2026-12-03T21:19:31Z');
			session.answerWith(recordedWithStatus(noFilterFile, 203));
			const found = expectItemsIn(await session.poll(), 31, noFilterFile);
			expectSources(found, {
				at: '2026-12-03T21:19:31Z',
				expires: '2026-12-03T21:20:05Z',
				lastModified: '2026-12-03T21:18:33Z',
				warning: true,
			});
		});
	});

	it('a manual run answered with 203 returns the sample with the source and the warning', async () => {
		await inSession('Language "en"', async (session) => {
			session.setClock('2026-12-03T21:50:53Z');
			session.answerWith(recordedWithStatus(exampleEnFile, 203));
			const run = await session.manual();
			expectRequestCount(run, 1);
			const item = expectSample(run, '2.49.0.1.578.0.20240319110603.082');
			expectSource(item, {
				at: '2026-12-03T21:50:53Z',
				expires: '2026-12-03T21:52:59Z',
				lastModified: '2026-12-03T21:50:52Z',
				warning: true,
			});
		});
	});
});
