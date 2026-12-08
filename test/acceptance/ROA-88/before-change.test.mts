// Criterion 4 of ROA-88: one unit test for each scenario of criteria 1 to 3, checking the same
// phrases with the checks of checks.mts. Each fails on the README before the change. See README.md
// in this directory.

import { describe, it } from 'vitest';
import {
	expectEveryFourItemsSentenceNamesBoth,
	expectEveryNoItemsSentenceNamesBoth,
	expectFourItemsInBothModes,
	expectNo429TooEarly,
	expectOceanOnLandNamed,
	expectOceanSentence,
	expectRawOneItem,
	expectTimingLimitNamed,
	expectTimingSentence,
	expectTooEarlyBlocksNameTheLimits,
	expectTooEarlyForRemovedBody,
	emptyResultsPart,
	readmeBlocks,
	sunEventsPart,
} from './checks.mts';

describe('ROA-88 criterion 4', () => {
	it('the README part on empty results names the Ocean Forecast on land and its message', () => {
		const blocks = readmeBlocks();
		expectOceanOnLandNamed(blocks);
		expectRawOneItem(emptyResultsPart(blocks), 'the part on empty results');
		expectOceanSentence(blocks);
		expectEveryNoItemsSentenceNamesBoth(blocks);
	});

	it('the README sun events example gives four items in Simplified and Selected Fields and one in Raw', () => {
		const blocks = readmeBlocks();
		expectFourItemsInBothModes(blocks);
		expectRawOneItem(sunEventsPart(blocks), 'the example for sun events');
		expectEveryFourItemsSentenceNamesBoth(blocks);
	});

	it('the README says the body limits keep the timing and the limit of 200 URLs removes it', () => {
		const blocks = readmeBlocks();
		expectTooEarlyForRemovedBody(blocks);
		expectTooEarlyBlocksNameTheLimits(blocks);
		expectTimingLimitNamed(blocks);
		expectTimingSentence(blocks);
		expectNo429TooEarly(blocks);
	});
});
