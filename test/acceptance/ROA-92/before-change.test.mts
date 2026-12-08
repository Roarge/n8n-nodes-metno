// Criterion 3 of ROA-92: one unit test for each scenario of criteria 1 and 2, checking the same
// things with the checks of checks.mts. Each fails on the README before the change. See README.md
// in this directory.

import { describe, it } from 'vitest';
import {
	expectAcceptedTrailingDotExample,
	expectEmailHostColon,
	expectNoBeforeTheseChecks,
	expectNoNotFollowedByPort,
	expectPortDigitsNothing,
	expectTrailingDotSentence,
	expectWholeContactSentence,
	readmeBlocks,
} from './checks.mts';

describe('ROA-92 criterion 3', () => {
	it('the README part on the credential says a colon with digits or nothing after it at the end of a web address host is accepted', () => {
		const blocks = readmeBlocks();
		expectNoNotFollowedByPort(blocks);
		expectPortDigitsNothing(blocks);
		expectEmailHostColon(blocks);
	});

	it('the README part on the credential says the dot at the end of a host is not dropped before the comparison with the example contacts', () => {
		const blocks = readmeBlocks();
		expectNoBeforeTheseChecks(blocks);
		expectTrailingDotSentence(blocks);
		expectAcceptedTrailingDotExample(blocks);
		expectWholeContactSentence(blocks);
	});
});
