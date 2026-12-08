// Test support for the ROA-81 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. The trigger runs through the session of the ROA-79 acceptance tests,
// whose fake poll context keeps static data for the whole session. Nothing here reaches the network.

import { emptyAnswer, type Answer } from '../ROA-34/harness.mts';

export {
	described,
	expectIfModifiedSince,
	expectNewItems,
	expectNothing,
	headerPairs,
	noFilterFile,
	noFilterImsFile,
	TriggerSession,
} from '../ROA-79/harness.mts';

/** A described 304: an empty body and only the Date and Expires headers. */
export function notModified(date: string, expires: string): Answer {
	return emptyAnswer(304, { date, expires });
}
