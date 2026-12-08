// Criterion 2 of ROA-81: the scenario of trigger.feature runs through the trigger, with MET's
// answers served by the test. The test checks the same outcomes as the scenario, fails before the
// change and passes after it. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	described,
	expectIfModifiedSince,
	expectNewItems,
	expectNothing,
	noFilterFile,
	noFilterImsFile,
	notModified,
	TriggerSession,
} from './harness.mts';

describe('ROA-81 criterion 2', () => {
	it('after a 304 the 18 ids that had left the feed more than 7 days earlier are emitted again', async () => {
		const session = new TriggerSession('Language "no" and Include Alerts Active at Start off');
		try {
			await session.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);
			await session.earlierPoll('2026-12-03T21:51:53Z', noFilterImsFile);

			session.setClock('2026-12-09T21:00:00Z');
			session.answerWith(notModified('Wed, 09 Dec 2026 21:00:00 GMT', 'Wed, 09 Dec 2026 21:01:10 GMT'));
			const notModifiedRun = await session.poll();
			expectIfModifiedSince(notModifiedRun, 'Thu, 03 Dec 2026 21:51:27 GMT');
			expectNothing(notModifiedRun);

			session.setClock('2026-12-11T12:00:00Z');
			session.answerWith(
				described(
					200,
					'application/json;charset=UTF-8',
					[['Last-Modified', 'Fri, 11 Dec 2026 11:59:00 GMT']],
					noFilterFile,
				),
				noFilterFile,
			);
			const laterRun = await session.poll();
			expectNewItems(laterRun, 18, noFilterFile, noFilterImsFile);
		} finally {
			session.end();
		}
	});
});
