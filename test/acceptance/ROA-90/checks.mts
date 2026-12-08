// Test support for the ROA-90 acceptance tests. It is not a test file. See README.md in this
// directory. It holds the checks that both readme.steps.mts and before-change.test.mts use. The
// README is read and split with the helpers of test/acceptance/ROA-84/checks.mts. Nothing here
// reaches the network.

import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import { repoFile } from '../ROA-11/package-loader.mts';
import {
	credentialHeading,
	holds,
	joined,
	sectionBlocks,
	sentencesOfBlocks,
	textBlocks,
	type Block,
} from '../ROA-84/checks.mts';

export { expectHostDot, readmeBlocks, type Block } from '../ROA-84/checks.mts';

export const termsHeading = 'Terms of service';
export const whatTheNodeDoesHeading = 'What the node does on your behalf';

export const termsUrl = 'https://api.met.no/doc/TermsOfService';
export const termsQuotation =
	'The Terms of Service constitute a legally binding agreement which must be read, understood and accepted by a human in authority before using our service.';

function holdsAll(text: string, phrases: string[]): boolean {
	return phrases.every((phrase) => holds(text, phrase));
}

function expectPartHolds(part: Block[], phrases: string[], where: string): void {
	const text = joined(part);
	const missing = phrases.filter((phrase) => !holds(text, phrase));
	expect(missing, `phrases missing from ${where}`).toEqual([]);
}

/** Some sentence of the blocks holds every phrase, in any letter case. */
function expectSentenceHolding(blocks: Block[], phrases: string[], where: string): void {
	const saying = sentencesOfBlocks(blocks).filter((sentence) => holdsAll(sentence, phrases));
	expect(saying.length, `sentences of ${where} holding ${phrases.join(', ')}`).toBeGreaterThan(0);
}

/** No sentence of the blocks holds every phrase, in any letter case. */
function expectNoSentenceHolding(blocks: Block[], phrases: string[], where: string): void {
	const offending = sentencesOfBlocks(blocks).filter((sentence) => holdsAll(sentence, phrases));
	expect(offending, `sentences of ${where} holding ${phrases.join(', ')}`).toEqual([]);
}

// Criterion 1

export function termsPart(blocks: Block[]): Block[] {
	return sectionBlocks(blocks, termsHeading);
}

/** First and sixth lines: the part holds the quotation of R-DOC-02 character for character. */
export function expectTermsQuotation(blocks: Block[]): void {
	expect(holds(joined(termsPart(blocks)), termsQuotation, true), 'the part on the terms holds the quotation of R-DOC-02').toBe(
		true,
	);
}

/** Second line. */
export function expectNoAcceptWhenYouUse(blocks: Block[]): void {
	const text = joined(termsPart(blocks));
	expect(holds(text, 'accept them when you use'), 'the part on the terms contains accept them when you use').toBe(false);
}

/** Third line, as far as a test can read it: the part names the HTTP Request node. */
export function expectHttpRequestNamed(blocks: Block[]): void {
	expectPartHolds(termsPart(blocks), ['HTTP Request'], 'the part on the terms');
}

/** Fourth line. */
export function expectOtherMeansStoreSentence(blocks: Block[]): void {
	expectSentenceHolding(termsPart(blocks), ['other means', 'store'], 'the part on the terms');
}

/** Fifth line, over the whole README. */
export function expectNoUseTheNodeOtherMeans(blocks: Block[]): void {
	expectNoSentenceHolding(textBlocks(blocks), ['use the node', 'other means'], 'the README');
}

const termsLink = /(?:^|[\s(<"])https:\/\/api\.met\.no\/doc\/TermsOfService(?=$|[\s)>"])/;

/** Sixth line, the link. */
export function expectTermsLink(blocks: Block[]): void {
	const linking = termsPart(blocks).filter((block) => termsLink.test(block.text));
	expect(linking.length, `paragraphs or list items of the part on the terms that link to ${termsUrl}`).toBeGreaterThan(0);
}

// Criterion 2

export function credentialPart(blocks: Block[]): Block[] {
	return sectionBlocks(blocks, credentialHeading);
}

export const loggingPhrases = ['logs', 'IP address', 'coordinates'];

/** First line, as far as a test can read it. */
export function expectLoggingNamed(blocks: Block[]): void {
	expectPartHolds(credentialPart(blocks), loggingPhrases, 'the part on the credential');
}

/** Second line, as far as a test can read it: the part names the User-Agent header. */
export function expectUserAgentNamed(blocks: Block[]): void {
	expectPartHolds(credentialPart(blocks), ['User-Agent'], 'the part on the credential');
}

/** Third line. */
export function expectLoggingSentence(blocks: Block[]): void {
	expectSentenceHolding(credentialPart(blocks), loggingPhrases, 'the part on the credential');
}

/** Fourth line. */
export function expectNoLogsReachSentence(blocks: Block[]): void {
	expectNoSentenceHolding(credentialPart(blocks), ['logs', 'reach'], 'the part on the credential');
}

// Criterion 3

export function whatTheNodeDoesPart(blocks: Block[]): Block[] {
	return sectionBlocks(blocks, whatTheNodeDoesHeading);
}

function expectBlockOfPartHolding(blocks: Block[], phrases: string[]): void {
	const saying = whatTheNodeDoesPart(blocks).filter((block) => holdsAll(block.text, phrases));
	expect(saying.length, `paragraphs or list items of the part on what the node does holding ${phrases.join(', ')}`).toBeGreaterThan(
		0,
	);
}

/** First line, as far as a test can read it. */
export function expectOneExecutionSpacing(blocks: Block[]): void {
	expectBlockOfPartHolding(blocks, ['200 ms', 'one execution']);
}

/** Second line, as far as a test can read it. */
export function expectSameTimeExecutions(blocks: Block[]): void {
	expectBlockOfPartHolding(blocks, ['same time']);
}

/** Third line. */
export function expect200MsInPart(blocks: Block[]): void {
	expectBlockOfPartHolding(blocks, ['200 ms']);
}

/** Fourth line, over the whole README. */
export function expectEvery200MsBlockNamesExecutions(blocks: Block[]): void {
	const offending = textBlocks(blocks)
		.filter((block) => holds(block.text, '200 ms') && !holdsAll(block.text, ['one execution', 'same time']))
		.map((block) => block.text);
	expect(offending, 'paragraphs or list items with 200 ms that lack one execution or same time').toEqual([]);
}

/** Fifth line, as far as a test can read it, with the phrases ROA-36 reads. */
export function expectSharedPackageLimit(blocks: Block[]): void {
	const text = joined(whatTheNodeDoesPart(blocks));
	expect(
		holds(text, '20 requests a second') || holds(text, '20 requests per second'),
		'the part on what the node does contains 20 requests a second or 20 requests per second',
	).toBe(true);
	expectPartHolds(whatTheNodeDoesPart(blocks), ['installations'], 'the part on what the node does');
}

// Criterion 4

/** First line: README.md as a file, every character of it. */
export function expectNoSemicolon(): void {
	const lines = readFileSync(repoFile('README.md'), 'utf8')
		.split(/\r?\n/)
		.filter((line) => line.includes(';'));
	expect(lines, 'lines of README.md with a semicolon').toEqual([]);
}

/** The forms of Contact the README lists as refused before this change. */
export const refusedForms = [
	'200 characters',
	'control characters',
	'host',
	'dot',
	'acmeweathersite.com',
	'support@acmeweathersite.com',
	'github.com/acmeweatherapp',
	'MyTestApp',
	'mozilla',
	'okhttp',
	'dalvik',
	'fhttp',
	'java',
	'example.com',
	'example.net',
	'example.org',
	'subdomains',
	'localhost',
	'.example',
	'.test',
	'.invalid',
	'.localhost',
];

/** Second line, as far as a test can read it. */
export function expectRefusedFormsListed(blocks: Block[]): void {
	expectPartHolds(credentialPart(blocks), refusedForms, 'the part on the credential');
}
