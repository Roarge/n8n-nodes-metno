// Test support for the ROA-92 acceptance tests. It is not a test file. See README.md in this
// directory. It holds the checks that both readme.steps.mts and before-change.test.mts use. The
// README is read and split with the helpers of test/acceptance/ROA-84/checks.mts, and the part on
// the credential is found as test/acceptance/ROA-90/checks.mts finds it. Nothing here reaches the
// network.

import { expect } from 'vitest';
import { holds, joined, sentencesOfBlocks, type Block } from '../ROA-84/checks.mts';
import { credentialPart } from '../ROA-90/checks.mts';

export { readmeBlocks, type Block } from '../ROA-84/checks.mts';
export { credentialPart } from '../ROA-90/checks.mts';

function holdsAll(text: string, phrases: string[]): boolean {
	return phrases.every((phrase) => holds(text, phrase));
}

/** The sentences of the part on the credential, list items included. */
function sentences(blocks: Block[]): string[] {
	return sentencesOfBlocks(credentialPart(blocks));
}

/** The sentences of the part on the credential, and its list items as a whole. */
function sentencesAndItems(blocks: Block[]): string[] {
	const part = credentialPart(blocks);
	return [...sentencesOfBlocks(part), ...part.filter((block) => block.kind === 'item').map((block) => block.text)];
}

function expectSomeHolding(units: string[], phrases: string[], what: string): void {
	const saying = units.filter((unit) => holdsAll(unit, phrases));
	expect(saying.length, `${what} of the part on the credential holding ${phrases.join(', ')}`).toBeGreaterThan(0);
}

function expectNoneHolding(units: string[], phrase: string, what: string): void {
	const offending = units.filter((unit) => holds(unit, phrase));
	expect(offending, `${what} of the part on the credential holding ${phrase}`).toEqual([]);
}

// Criterion 1

export const notFollowedByPort = 'not followed by a port';
export const portPhrases = ['port', 'digits', 'nothing'];

/** No sentence or list item of the part on the credential holds "not followed by a port". */
export function expectNoNotFollowedByPort(blocks: Block[]): void {
	expectNoneHolding(sentencesAndItems(blocks), notFollowedByPort, 'sentences or list items');
}

/** A sentence or list item of the part on the credential holds "port", "digits" and "nothing". */
export function expectPortDigitsNothing(blocks: Block[]): void {
	expectSomeHolding(sentencesAndItems(blocks), portPhrases, 'sentences or list items');
}

/**
 * A sentence or list item of the part on the credential holds "email address", "host", and ":" or
 * "colon".
 */
export function expectEmailHostColon(blocks: Block[]): void {
	const saying = sentencesAndItems(blocks).filter(
		(unit) => holdsAll(unit, ['email address', 'host']) && (unit.includes(':') || holds(unit, 'colon')),
	);
	expect(
		saying.length,
		'sentences or list items of the part on the credential holding email address, host and a colon',
	).toBeGreaterThan(0);
}

// Criterion 2

export const beforeTheseChecks = 'before these checks';
export const trailingDotPhrases = ['one dot at the end', 'host'];
export const wholeContactPhrases = ['example contacts', 'whole Contact'];
export const acceptedTrailingDot = 'ops@team.org.';

/** No sentence or list item of the part on the credential holds "before these checks". */
export function expectNoBeforeTheseChecks(blocks: Block[]): void {
	expectNoneHolding(sentencesAndItems(blocks), beforeTheseChecks, 'sentences or list items');
}

/** A sentence of the part on the credential holds "one dot at the end" and "host". */
export function expectTrailingDotSentence(blocks: Block[]): void {
	expectSomeHolding(sentences(blocks), trailingDotPhrases, 'sentences');
}

/** A sentence of the part on the credential holds "example contacts" and "whole Contact". */
export function expectWholeContactSentence(blocks: Block[]): void {
	expectSomeHolding(sentences(blocks), wholeContactPhrases, 'sentences');
}

/** The part on the credential holds "ops@team.org.". */
export function expectAcceptedTrailingDotExample(blocks: Block[]): void {
	expect(
		holds(joined(credentialPart(blocks)), acceptedTrailingDot),
		`the part on the credential holds ${acceptedTrailingDot}`,
	).toBe(true);
}
