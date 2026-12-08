// Step definitions for test/acceptance/ROA-88/readme.feature. See README.md in this directory.
// Every step of the feature is defined here. The checks are in checks.mts, which
// before-change.test.mts uses as well. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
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
	whatTheNodeDoesPart,
	type Block,
} from './checks.mts';

interface Roa88 {
	/** Every heading, paragraph and list item of the README. */
	blocks?: Block[];
	/** Which part of the README is being read. */
	part?: 'empty results' | 'sun events' | 'what the node does';
}

interface State {
	roa88?: Roa88;
}

function ours(state: State): Roa88 {
	state.roa88 ??= {};
	return state.roa88;
}

function blocksOf(state: State): Block[] {
	const blocks = ours(state).blocks;
	expect(blocks, 'the README has been read').toBeDefined();
	return blocks as Block[];
}

function expectPart(state: State, part: Roa88['part']): void {
	expect(ours(state).part, 'the part of the README being read').toBe(part);
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/** A step pattern that matches exactly the given step text. */
function step(text: string): RegExp {
	return new RegExp(`^${escapeRegExp(text)}$`);
}

Given(step('the README'), (state: State) => {
	ours(state).blocks = readmeBlocks();
});

When(step('a reviewer reads the part on empty results'), (state: State) => {
	emptyResultsPart(blocksOf(state));
	ours(state).part = 'empty results';
});

When(step('a reviewer reads the example for sun events'), (state: State) => {
	sunEventsPart(blocksOf(state));
	ours(state).part = 'sun events';
});

When(step('a reviewer reads the part on what the node does'), (state: State) => {
	whatTheNodeDoesPart(blocksOf(state));
	ours(state).part = 'what the node does';
});

// Criterion 1

Then(
	step(
		'it says that an Ocean Forecast for a point on land, which MET answers with no time steps, fails the item with "There is no ocean forecast for this location" in Simplified and Selected Fields output, instead of giving no items',
	),
	(state: State) => {
		expectPart(state, 'empty results');
		expectOceanOnLandNamed(blocksOf(state));
	},
);

Then(step("it says that Raw output gives one item holding MET's answer"), (state: State) => {
	expectPart(state, 'empty results');
	expectRawOneItem(emptyResultsPart(blocksOf(state)), 'the part on empty results');
});

Then(
	step('a sentence or list item of that part contains both "Ocean Forecast" and "There is no ocean forecast for this location"'),
	(state: State) => {
		expectPart(state, 'empty results');
		expectOceanSentence(blocksOf(state));
	},
);

Then(
	step(
		'every sentence of the README that contains "no items" and also "features", "time steps" or "alert" contains both "Simplified" and "Selected Fields"',
	),
	(state: State) => {
		expectEveryNoItemsSentenceNamesBoth(blocksOf(state));
	},
);

// Criterion 2

Then(step('it says that each request gives four items in Simplified and in Selected Fields output'), (state: State) => {
	expectPart(state, 'sun events');
	expectFourItemsInBothModes(blocksOf(state));
});

Then(step('it says that Raw output gives one item for each request'), (state: State) => {
	expectPart(state, 'sun events');
	expectRawOneItem(sunEventsPart(blocksOf(state)), 'the example for sun events');
});

Then(
	step('every sentence of the README that contains "four items" contains both "Simplified" and "Selected Fields"'),
	(state: State) => {
		expectEveryFourItemsSentenceNamesBoth(blocksOf(state));
	},
);

// Criterion 3

Then(
	step(
		'it gives "MET Norway allows this request again at <time>" for a body that was over 512 kB, or was removed to keep the store within 20 bodies and 1 MB, as its timing stays',
	),
	(state: State) => {
		expectPart(state, 'what the node does');
		expectTooEarlyForRemovedBody(blocksOf(state));
	},
);

Then(
	step(
		'the paragraph or list item that contains "allows this request again" contains "512 kB", "20 bodies" and "1 MB", and does not contain "store limits"',
	),
	(state: State) => {
		expectTooEarlyBlocksNameTheLimits(blocksOf(state));
	},
);

Then(
	step(
		'it says that the node keeps the timing of at most 200 URLs, and that a request for a URL whose timing was removed under that limit is sent again even before its allowed time',
	),
	(state: State) => {
		expectPart(state, 'what the node does');
		expectTimingLimitNamed(blocksOf(state));
	},
);

Then(step('a sentence or list item of that part contains "200", "timing" and "again"'), (state: State) => {
	expectPart(state, 'what the node does');
	expectTimingSentence(blocksOf(state));
});

Then(step('no paragraph or list item that contains "429" contains "allows this request again"'), (state: State) => {
	expectNo429TooEarly(blocksOf(state));
});
