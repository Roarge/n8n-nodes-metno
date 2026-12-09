// Criterion 3 of ROA-100: one unit test for each scenario of criteria 1 and 2, checking the same
// phrases with the checks of checks.mts. Each fails on the change log before the change. See
// README.md in this directory.

import { describe, it } from 'vitest';
import { changelogEntry, expectNextAllowedTimePhrases, expectStoredCapFilePhrases } from './checks.mts';

describe('ROA-100 criterion 3', () => {
	it('the entry of ROA-98 gives the next allowed time of a CAP file from its receipt, Date and Expires', () => {
		expectNextAllowedTimePhrases(changelogEntry());
	});

	it('the entry of ROA-98 says a CAP file is asked for again only when its body is not in the store', () => {
		expectStoredCapFilePhrases(changelogEntry());
	});
});
