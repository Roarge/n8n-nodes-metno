// Test support for the ROA-88 acceptance tests. It is not a test file. See README.md in this
// directory. It holds the checks that both readme.steps.mts and before-change.test.mts use. The
// README is read and split with the helpers of test/acceptance/ROA-84/checks.mts. Nothing here
// reaches the network.

import { expect } from 'vitest';
import {
	emptyResultsHeading,
	holds,
	sectionBlocks,
	sentencesOfBlocks,
	sunEventsHeading,
	textBlocks,
	type Block,
} from '../ROA-84/checks.mts';

export {
	emptyResultsHeading,
	expectEveryNoItemsSentenceNamesBoth,
	expectNo429TooEarly,
	expectRawOneItem,
	readmeBlocks,
	sectionBlocks,
	sunEventsHeading,
	type Block,
} from '../ROA-84/checks.mts';

export const whatTheNodeDoesHeading = 'What the node does on your behalf';
export const inlandMessage = 'There is no ocean forecast for this location';
export const tooEarlyPhrase = 'allows this request again';

/** The sentences of the blocks, and the list items among them as a whole. */
function sentencesAndItems(blocks: Block[]): string[] {
	return [...sentencesOfBlocks(blocks), ...blocks.filter((block) => block.kind === 'item').map((block) => block.text)];
}

function holdsAll(text: string, phrases: string[]): boolean {
	return phrases.every((phrase) => holds(text, phrase));
}

/** Some sentence or list item of the blocks holds every phrase, in any letter case. */
export function expectUnitHolding(blocks: Block[], phrases: string[], where: string): void {
	const saying = sentencesAndItems(blocks).filter((unit) => holdsAll(unit, phrases));
	expect(saying.length, `sentences or list items of ${where} holding ${phrases.join(', ')}`).toBeGreaterThan(0);
}

// Criterion 1

export function emptyResultsPart(blocks: Block[]): Block[] {
	return sectionBlocks(blocks, emptyResultsHeading);
}

/** First line, as far as a test can read it: the part names the Ocean Forecast, its message and both output modes. */
export function expectOceanOnLandNamed(blocks: Block[]): void {
	const text = emptyResultsPart(blocks)
		.map((block) => block.text)
		.join(' ');
	const missing = ['Ocean Forecast', inlandMessage, 'Simplified', 'Selected Fields'].filter((phrase) => !holds(text, phrase));
	expect(missing, 'phrases missing from the part on empty results').toEqual([]);
}

/** Third line. */
export function expectOceanSentence(blocks: Block[]): void {
	expectUnitHolding(emptyResultsPart(blocks), ['Ocean Forecast', inlandMessage], 'the part on empty results');
}

// Criterion 2

export function sunEventsPart(blocks: Block[]): Block[] {
	return sectionBlocks(blocks, sunEventsHeading);
}

/** First line, as far as a test can read it. */
export function expectFourItemsInBothModes(blocks: Block[]): void {
	const saying = sentencesOfBlocks(sunEventsPart(blocks)).filter((sentence) =>
		holdsAll(sentence, ['four items', 'Simplified', 'Selected Fields']),
	);
	expect(saying.length, 'sentences of the sun events example with four items, Simplified and Selected Fields').toBeGreaterThan(0);
}

/** Third line, over the whole README. */
export function expectEveryFourItemsSentenceNamesBoth(blocks: Block[]): void {
	const offending = sentencesOfBlocks(textBlocks(blocks)).filter(
		(sentence) => holds(sentence, 'four items') && !holdsAll(sentence, ['Simplified', 'Selected Fields']),
	);
	expect(offending, 'sentences with four items that lack Simplified or Selected Fields').toEqual([]);
}

// Criterion 3

export function whatTheNodeDoesPart(blocks: Block[]): Block[] {
	return sectionBlocks(blocks, whatTheNodeDoesHeading);
}

const tooEarlyWithTime = /MET Norway allows this request again at (?:<time>|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)/i;
export const bodyLimitPhrases = ['512 kB', '20 bodies', '1 MB'];

/** First line, as far as a test can read it: the message with its time, beside the limits that keep the timing. */
export function expectTooEarlyForRemovedBody(blocks: Block[]): void {
	const saying = whatTheNodeDoesPart(blocks).filter(
		(block) => tooEarlyWithTime.test(block.text) && holdsAll(block.text, bodyLimitPhrases),
	);
	expect(
		saying.length,
		'paragraphs or list items of the part on what the node does with the message, its time, 512 kB, 20 bodies and 1 MB',
	).toBeGreaterThan(0);
}

/** Second line: every paragraph or list item of the README that holds allows this request again. */
export function expectTooEarlyBlocksNameTheLimits(blocks: Block[]): void {
	const holding = textBlocks(blocks).filter((block) => holds(block.text, tooEarlyPhrase));
	expect(holding.length, `paragraphs or list items with ${tooEarlyPhrase}`).toBeGreaterThan(0);
	const offending = holding
		.filter((block) => !holdsAll(block.text, bodyLimitPhrases) || holds(block.text, 'store limits'))
		.map((block) => block.text);
	expect(offending, `paragraphs or list items with ${tooEarlyPhrase} that lack a limit or hold store limits`).toEqual([]);
}

/** Third line, as far as a test can read it. */
export function expectTimingLimitNamed(blocks: Block[]): void {
	const text = whatTheNodeDoesPart(blocks)
		.map((block) => block.text)
		.join(' ');
	const missing = ['200', 'timing', 'again'].filter((phrase) => !holds(text, phrase));
	expect(missing, 'phrases missing from the part on what the node does').toEqual([]);
}

/** Fourth line. */
export function expectTimingSentence(blocks: Block[]): void {
	expectUnitHolding(whatTheNodeDoesPart(blocks), ['200', 'timing', 'again'], 'the part on what the node does');
}
