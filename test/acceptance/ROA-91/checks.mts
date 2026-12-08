// Test support for the ROA-91 acceptance tests. It is not a test file. See README.md in this
// directory. It holds the checks that both readme.steps.mts and before-change.test.mts use. The
// README is read and split with the helpers of test/acceptance/ROA-84/checks.mts, and the checks
// that ROA-90 already made are taken from test/acceptance/ROA-90/checks.mts. Nothing here reaches
// the network.

import { expect } from 'vitest';
import { holds, sentencesOf, sentencesOfBlocks, textBlocks, type Block } from '../ROA-84/checks.mts';
import { credentialPart, termsPart, termsQuotation, whatTheNodeDoesPart } from '../ROA-90/checks.mts';

export { readmeBlocks, type Block } from '../ROA-84/checks.mts';
export {
	credentialPart,
	expectEvery200MsBlockNamesExecutions,
	expectHostDot,
	expectRefusedFormsListed,
	expectSameTimeExecutions,
	expectSharedPackageLimit,
	expectTermsLink,
	expectTermsQuotation,
	termsPart,
	whatTheNodeDoesPart,
} from '../ROA-90/checks.mts';

function holdsAll(text: string, phrases: string[]): boolean {
	return phrases.every((phrase) => holds(text, phrase));
}

/** The sentences of the blocks, and the list items among them as a whole. */
function sentencesAndItems(blocks: Block[]): string[] {
	return [...sentencesOfBlocks(blocks), ...blocks.filter((block) => block.kind === 'item').map((block) => block.text)];
}

// Criterion 1

export const refusedMessage = 'The Contact in the MET Norway Weather API credential cannot be used';
export const refusedDescription =
	'Enter an email address or a web address where MET Norway can reach whoever runs this n8n instance.';

/** The phrases of criterion 1 that a sentence or list item of the part on the credential holds, each line a set. */
export const refusalPhrases: string[][] = [
	['is empty'],
	['one @'],
	['before the @'],
	['no host'],
	['host', 'space'],
	['begins with a dot', 'two dots in a row'],
];

/** A sentence or list item of the part on the credential holds every phrase of the set. */
export function expectCredentialUnitHolding(blocks: Block[], phrases: string[]): void {
	const saying = sentencesAndItems(credentialPart(blocks)).filter((unit) => holdsAll(unit, phrases));
	expect(saying.length, `sentences or list items of the part on the credential holding ${phrases.join(', ')}`).toBeGreaterThan(
		0,
	);
}

/** First line, as far as a test can read it: every refusal the issue adds is named. */
export function expectEveryRefusalNamed(blocks: Block[]): void {
	const missing = refusalPhrases.filter(
		(phrases) => !sentencesAndItems(credentialPart(blocks)).some((unit) => holdsAll(unit, phrases)),
	);
	expect(missing, 'phrase sets that no sentence or list item of the part on the credential holds').toEqual([]);
}

/** Second line, as far as a test can read it. */
export function expectAnyLetterCase(blocks: Block[]): void {
	const text = credentialPart(blocks)
		.map((block) => block.text)
		.join(' ');
	expect(holds(text, 'any letter case'), 'the part on the credential contains any letter case').toBe(true);
}

/** Third line, as far as a test can read it: the part holds the message and the description. */
export function expectMessageAndDescription(blocks: Block[]): void {
	const text = credentialPart(blocks)
		.map((block) => block.text)
		.join(' ');
	expect(holds(text, refusedMessage, true), `the part on the credential contains ${refusedMessage}`).toBe(true);
	expect(holds(text, refusedDescription), `the part on the credential contains ${refusedDescription}`).toBe(true);
}

/** Fourth line: the message in the letter case given. */
export function expectMessageInLetterCase(blocks: Block[]): void {
	const text = credentialPart(blocks)
		.map((block) => block.text)
		.join(' ');
	expect(holds(text, refusedMessage, true), `the part on the credential contains ${refusedMessage}`).toBe(true);
}

// Criterion 2

export const refusesOpening = 'What the node refuses';

/**
 * The list of refused contacts: the list items that come straight after the one paragraph of the
 * part on the credential that begins with "What the node refuses", in any letter case.
 */
export function refusedList(blocks: Block[]): string[] {
	const part = credentialPart(blocks);
	const starts = part
		.map((block, index) => ({ block, index }))
		.filter(({ block }) => block.kind === 'paragraph' && block.text.toLowerCase().startsWith(refusesOpening.toLowerCase()));
	expect(starts.length, `paragraphs of the part on the credential that begin with ${refusesOpening}`).toBe(1);
	const items: string[] = [];
	for (const block of part.slice((starts[0] as { index: number }).index + 1)) {
		if (block.kind !== 'item') {
			break;
		}
		items.push(block.text);
	}
	expect(items.length, 'items of the list of refused contacts').toBeGreaterThan(0);
	return items;
}

const capital = /^\p{Lu}/u;
const lowerCase = /^\p{Ll}/u;

/** Items that break the form where every item begins with a capital letter and ends with a full stop. */
function breaksCapitalForm(items: string[]): string[] {
	return items.filter((item) => !capital.test(item) || !item.endsWith('.'));
}

/**
 * Items that break the form where every item begins with a lower-case letter, is one sentence,
 * and ends with a full stop only when it is the last item.
 */
function breaksLowerCaseForm(items: string[]): string[] {
	return items.filter(
		(item, index) =>
			!lowerCase.test(item) || sentencesOf(item).length !== 1 || (index < items.length - 1 && item.endsWith('.')),
	);
}

/** Second line, and as far as a test can read it the first. */
export function expectOneForm(blocks: Block[]): void {
	const items = refusedList(blocks);
	const capitalBreaks = breaksCapitalForm(items);
	const lowerCaseBreaks = breaksLowerCaseForm(items);
	expect(
		capitalBreaks.length === 0 || lowerCaseBreaks.length === 0,
		`the list of refused contacts keeps to one form. Items out of the capital form: ${JSON.stringify(capitalBreaks)}. Items out of the lower-case form: ${JSON.stringify(lowerCaseBreaks)}`,
	).toBe(true);
}

// Criterion 3

/** Third line. */
export function expectNoReadAndAccept(blocks: Block[]): void {
	const offending = sentencesOfBlocks(termsPart(blocks)).filter((sentence) => holds(sentence, 'you must read and accept them'));
	expect(offending, 'sentences of the part on the terms holding you must read and accept them').toEqual([]);
}

/** Fourth line, and as far as a test can read it the first. */
export function expectAuthorityOutsideQuotation(blocks: Block[]): void {
	const saying = termsPart(blocks).filter(
		(block) => block.kind === 'paragraph' && !holds(block.text, termsQuotation, true) && holds(block.text, 'authority'),
	);
	expect(saying.length, 'paragraphs of the part on the terms, other than the quotation, holding authority').toBeGreaterThan(0);
}

// Criterion 4

function expectBlockOfPartHolding(blocks: Block[], phrases: string[]): void {
	const saying = whatTheNodeDoesPart(blocks).filter((block) => holdsAll(block.text, phrases));
	expect(saying.length, `paragraphs or list items of the part on what the node does holding ${phrases.join(', ')}`).toBeGreaterThan(
		0,
	);
}

/** First line, as far as a test can read it. */
export function expectOneRunSpacing(blocks: Block[]): void {
	expectBlockOfPartHolding(blocks, ['200 ms', 'one run']);
}

/** Second line, as far as a test can read it. */
export function expectRunsInOneExecution(blocks: Block[]): void {
	expectBlockOfPartHolding(blocks, ['one execution', 'loop']);
}

/** Fourth line, over the whole README. */
export function expectNoOneExecutionSpacing(blocks: Block[]): void {
	const offending = sentencesOfBlocks(textBlocks(blocks)).filter((sentence) =>
		holdsAll(sentence, ['200 ms', 'requests of one execution']),
	);
	expect(offending, 'sentences of the README holding 200 ms and requests of one execution').toEqual([]);
}

/** Fifth line. */
export function expectOneRunLoopBlock(blocks: Block[]): void {
	expectBlockOfPartHolding(blocks, ['200 ms', 'one run', 'loop']);
}
