// ROA-81: a 304 moves the last-seen time only of the ids of the feed's last full answer. After a
// stored 200 body with no list of alerts, such as {}, that answer has no ids, so the 304s that
// follow move none. The ids seen before are then forgotten 7 days after they were last present,
// and a later 200 emits them again. See docs/decisions/ROA-81.md.

import { describe, it } from 'vitest';
import { described, expectIdsOf, expectRequestCount, TriggerSession } from './acceptance/ROA-79/harness.mts';
import { describedText, emptyWith } from './acceptance/ROA-81/harness.mts';

const settings = 'Language "no" and Include Alerts Active at Start off';
const noFilterFile = 'test/fixtures/metalerts/ma-current-nofilter.json';
const jsonType = 'application/json;charset=UTF-8';

describe('ROA-81: 304 after a stored body with no list of alerts', () => {
	it('moves no id, so the 31 ids of the earlier full answer are forgotten and emitted again on 11 December', async () => {
		const session = new TriggerSession(settings);
		try {
			await session.earlierPoll('2026-12-03T21:19:31Z', noFilterFile);

			session.setClock('2026-12-03T21:35:00Z');
			session.answerWith(
				describedText(200, jsonType, [['Last-Modified', 'Thu, 03 Dec 2026 21:34:00 GMT']], '{}'),
			);
			// What the poll of 21:35 emits or raises is not checked here.
			expectRequestCount(await session.poll(), 1);

			// Less than 7 days before the last poll: a 304 that moved the ids seen before would keep them.
			session.setClock('2026-12-09T21:00:00Z');
			session.answerWith(
				emptyWith(304, [
					['Date', 'Wed, 09 Dec 2026 21:00:00 GMT'],
					['Expires', 'Wed, 09 Dec 2026 21:01:10 GMT'],
				]),
			);
			expectRequestCount(await session.poll(), 1);

			session.setClock('2026-12-11T12:00:00Z');
			session.answerWith(
				described(200, jsonType, [['Last-Modified', 'Fri, 11 Dec 2026 11:59:00 GMT']], noFilterFile),
			);
			const run = await session.poll();
			expectIdsOf(run, noFilterFile);
		} finally {
			session.end();
		}
	});
});
