// Test support for the ROA-84 acceptance tests. It is not a test file. See README.md in this
// directory. It reads parameter descriptions of the two nodes and the README, splits texts into
// sentences, paragraphs and list items as the issue defines them, and holds the checks that both
// the step definitions and before-change.test.mts use. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import { listedTypes, Parameters, parametersFor, type NodeProperty } from '../ROA-35/harness.mts';
import { repoFile } from '../ROA-11/package-loader.mts';

export const weatherNodeName = 'MET Norway Weather';
export const triggerNodeName = 'MET Norway Weather Alert Trigger';

// Texts

/** Whether text contains phrase, in any letter case unless caseSensitive. */
export function holds(text: string, phrase: string, caseSensitive = false): boolean {
	return caseSensitive ? text.includes(phrase) : text.toLowerCase().includes(phrase.toLowerCase());
}

const egMark = '\u0000EG\u0000';

/**
 * The sentences of one description, paragraph or list item. A sentence ends with ". ", "? " or
 * "! ", or at the end of the text, and "e.g." does not end one.
 */
export function sentencesOf(text: string): string[] {
	const flat = text.replace(/\s+/g, ' ').trim().replace(/e\.g\./gi, (found) => found.replace(/\./g, egMark));
	return flat
		.split(/(?<=[.?!]) /)
		.map((sentence) => sentence.split(egMark).join('.').trim())
		.filter((sentence) => sentence.length > 0);
}

// Parameters of the nodes

async function nodeProperties(displayName: string): Promise<NodeProperty[]> {
	const found = (await listedTypes()).filter(
		(type) => type.kind === 'node' && type.description.displayName === displayName,
	);
	expect(found.length, `nodes in package.json with display name ${displayName}`).toBe(1);
	const properties = (found[0] as { description: Record<string, unknown> }).description.properties;
	expect(Array.isArray(properties), `${displayName} has a properties list`).toBe(true);
	return properties as NodeProperty[];
}

/** The one shown parameter with this display name, on the MET Norway Weather node for a resource and an operation. */
export async function weatherParameter(resource: string, operation: string, displayName: string): Promise<Record<string, unknown>> {
	const parameters = await parametersFor(resource, operation);
	return parameters.find(displayName).property as Record<string, unknown>;
}

/** The one top-level parameter of the MET Norway Weather node with the display name Output. */
export async function weatherOutputParameter(): Promise<Record<string, unknown>> {
	const outputs = (await nodeProperties(weatherNodeName)).filter((property) => property.displayName === 'Output');
	expect(outputs.length, 'top-level parameters named Output on the MET Norway Weather node').toBe(1);
	return outputs[0] as Record<string, unknown>;
}

/** The one shown parameter with this display name on the MET Norway Weather Alert Trigger. */
export async function triggerParameter(displayName: string): Promise<Record<string, unknown>> {
	const parameters = new Parameters(await nodeProperties(triggerNodeName));
	return parameters.find(displayName).property as Record<string, unknown>;
}

export function descriptionOf(parameter: Record<string, unknown>): string {
	const description = parameter.description;
	expect(typeof description, `the description of ${String(parameter.displayName)}`).toBe('string');
	return description as string;
}

// Checks of a description, or of any text

export function expectContains(text: string, phrases: string[], caseSensitive = false): void {
	const missing = phrases.filter((phrase) => !holds(text, phrase, caseSensitive));
	expect(missing, `phrases missing from: ${text}`).toEqual([]);
}

export function expectNotContains(text: string, phrases: string[], caseSensitive = false): void {
	const present = phrases.filter((phrase) => holds(text, phrase, caseSensitive));
	expect(present, `phrases present in: ${text}`).toEqual([]);
}

/** Criterion 1, first line. */
export function expectNoSubseasonalWindSentence(output: string): void {
	const offending = sentencesOf(output).filter((sentence) => holds(sentence, 'Subseasonal') && holds(sentence, 'coming from'));
	expect(offending, 'sentences of the Output description with both Subseasonal and coming from').toEqual([]);
}

/** Criterion 1, second line, as far as a test can read it. The rest is for review. */
export function expectForecastNowcastWind(output: string): void {
	const windSentences = sentencesOf(output).filter((sentence) => holds(sentence, 'wind') && holds(sentence, 'coming from'));
	expect(windSentences.length, `sentences with wind and coming from in: ${output}`).toBeGreaterThan(0);
	expectContains(output, ['Forecast', 'Nowcast']);
}

export const outputPhrases = ['e.g.', 'coming from', 'radar', 'moving towards'];

/** Criterion 2, third line. */
export function expectRiskMatrixColourOptions(parameter: Record<string, unknown>): void {
	expect(parameter.type, 'the type of Risk Matrix Colour').toBe('options');
	expect(Array.isArray(parameter.options), 'Risk Matrix Colour has options').toBe(true);
	const options = (parameter.options as Array<Record<string, unknown>>)
		.map((option) => ({ name: option.name, value: option.value }))
		.sort((a, b) => String(a.name).localeCompare(String(b.name)));
	expect(options).toEqual([
		{ name: 'Any', value: '' },
		{ name: 'Orange', value: 'orange' },
		{ name: 'Red', value: 'red' },
		{ name: 'Yellow', value: 'yellow' },
	]);
	expect(parameter.default, 'the default of Risk Matrix Colour, the value of Any').toBe('');
}

// The README

/** A heading, paragraph or list item of the README, its text with blockquote marks, backticks and asterisks removed. */
export interface Block {
	kind: 'heading' | 'paragraph' | 'item';
	/** The heading level, for a heading. */
	level: number;
	text: string;
}

export function readmeBlocks(): Block[] {
	const markdown = readFileSync(repoFile('README.md'), 'utf8');
	const blocks: Block[] = [];
	let current: { kind: 'paragraph' | 'item'; lines: string[] } | undefined;
	const close = (): void => {
		if (current !== undefined) {
			blocks.push({ kind: current.kind, level: 0, text: clean(current.lines.join(' ')) });
			current = undefined;
		}
	};
	for (const rawLine of markdown.split(/\r?\n/)) {
		const line = rawLine.replace(/^[ \t]*(?:>[ \t]?)+/, '');
		const heading = /^\s{0,3}(#{1,6})\s+(.*)$/.exec(line);
		const item = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);
		if (line.trim() === '') {
			close();
		} else if (heading !== null) {
			close();
			blocks.push({ kind: 'heading', level: (heading[1] as string).length, text: clean(heading[2] as string) });
		} else if (item !== null) {
			close();
			current = { kind: 'item', lines: [item[1] as string] };
		} else if (current === undefined) {
			current = { kind: 'paragraph', lines: [line] };
		} else {
			current.lines.push(line);
		}
	}
	close();
	return blocks;
}

function clean(text: string): string {
	return text.replace(/[`*]/g, '').replace(/\s+/g, ' ').trim();
}

/** The paragraphs and list items of the README. */
export function textBlocks(blocks: Block[]): Block[] {
	return blocks.filter((block) => block.kind !== 'heading');
}

/**
 * The paragraphs and list items of every section whose heading contains the phrase, in any
 * letter case. A section runs to the next heading of the same or a higher level.
 */
export function sectionBlocks(blocks: Block[], headingPhrase: string): Block[] {
	const found: Block[] = [];
	let level = 0;
	let headings = 0;
	for (const block of blocks) {
		if (block.kind === 'heading') {
			if (level > 0 && block.level <= level) {
				level = 0;
			}
			if (level === 0 && holds(block.text, headingPhrase)) {
				level = block.level;
				headings += 1;
			}
		} else if (level > 0) {
			found.push(block);
		}
	}
	expect(headings, `README headings containing ${headingPhrase}`).toBeGreaterThan(0);
	return found;
}

export function sentencesOfBlocks(blocks: Block[]): string[] {
	return blocks.flatMap((block) => sentencesOf(block.text));
}

export function joined(blocks: Block[]): string {
	return blocks.map((block) => block.text).join(' ');
}

export const credentialHeading = 'Contact';
export const emptyResultsHeading = 'Empty results';
export const sunEventsHeading = 'sun events';
export const triggerHeading = 'alert trigger';

const timeForm = String.raw`(?:<time>|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)`;
export const pausedMessage = 'Requests to MET Norway are paused until';
export const tooEarlyMessage = 'MET Norway allows this request again at';

/** Criterion 4, first and second lines, as far as a test can read them: the message with its time. */
export function expectMessageWithTime(blocks: Block[], message: string): void {
	const pattern = new RegExp(`${message} ${timeForm}`);
	const holding = textBlocks(blocks).filter((block) => pattern.test(block.text));
	expect(holding.length, `paragraphs or list items with ${message} <time>`).toBeGreaterThan(0);
}

/** Criterion 4, third line. */
export function expectNo429TooEarly(blocks: Block[]): void {
	const offending = textBlocks(blocks)
		.filter((block) => holds(block.text, '429') && holds(block.text, 'allows this request again'))
		.map((block) => block.text);
	expect(offending, 'paragraphs or list items with both 429 and allows this request again').toEqual([]);
}

/** Criterion 4, fourth line. */
export function expectTimeInUtc(blocks: Block[]): void {
	const form = /YYYY-MM-DDTHH:MM:SSZ|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/;
	const holding = textBlocks(blocks).filter(
		(block) => holds(block.text, pausedMessage, true) || holds(block.text, tooEarlyMessage, true),
	);
	expect(holding.length, 'paragraphs or list items holding either message').toBeGreaterThan(0);
	const saying = holding.filter((block) => holds(block.text, 'UTC') && form.test(block.text));
	expect(saying.map((block) => block.text), 'of those holding either message, the ones that give UTC and the form').not.toEqual([]);
}

/** Criterion 5, first line, as far as a test can read it. */
export function expectEmptySimplifiedAndSelected(blocks: Block[]): void {
	const saying = sentencesOfBlocks(sectionBlocks(blocks, emptyResultsHeading)).filter(
		(sentence) =>
			holds(sentence, 'no items') &&
			(holds(sentence, 'features') || holds(sentence, 'time steps')) &&
			holds(sentence, 'Simplified') &&
			holds(sentence, 'Selected Fields'),
	);
	expect(saying.length, 'sentences on empty results giving no items in Simplified and Selected Fields').toBeGreaterThan(0);
}

/** Criterion 5, second line, over the whole README. */
export function expectEveryNoItemsSentenceNamesBoth(blocks: Block[]): void {
	const offending = sentencesOfBlocks(textBlocks(blocks)).filter(
		(sentence) =>
			holds(sentence, 'no items') &&
			(holds(sentence, 'features') || holds(sentence, 'time steps') || holds(sentence, 'alert')) &&
			!(holds(sentence, 'Simplified') && holds(sentence, 'Selected Fields')),
	);
	expect(offending, 'sentences with no items that lack Simplified or Selected Fields').toEqual([]);
}

/** A sentence of the blocks that contains both Raw and one item. */
export function expectRawOneItem(blocks: Block[], where: string): void {
	const saying = sentencesOfBlocks(blocks).filter((sentence) => holds(sentence, 'Raw') && holds(sentence, 'one item'));
	expect(saying.length, `sentences of ${where} with Raw and one item`).toBeGreaterThan(0);
}

/** Criterion 6, first line. */
export function expectFourItemsOnlyWithSimplified(blocks: Block[]): void {
	const inExample = sentencesOfBlocks(sectionBlocks(blocks, sunEventsHeading)).filter((sentence) => holds(sentence, 'four items'));
	expect(inExample.length, 'sentences of the sun events example with four items').toBeGreaterThan(0);
	const offending = sentencesOfBlocks(textBlocks(blocks)).filter(
		(sentence) => holds(sentence, 'four items') && !holds(sentence, 'Simplified'),
	);
	expect(offending, 'sentences with four items and without Simplified').toEqual([]);
}

/** Criterion 7, second line. */
export function expectHostDot(blocks: Block[]): void {
	const part = sectionBlocks(blocks, credentialHeading);
	const units = [...sentencesOfBlocks(part), ...part.filter((block) => block.kind === 'item').map((block) => block.text)];
	const saying = units.filter((unit) => holds(unit, 'host') && holds(unit, 'dot'));
	expect(saying.length, 'sentences or list items of the part on the credential with host and dot').toBeGreaterThan(0);
}

export const newAlertPhrases = ['one item for each new', 'one item per new'];

/** Criterion 8, second line. */
export function expectOneItemPerNewAlert(blocks: Block[]): void {
	const text = joined(sectionBlocks(blocks, triggerHeading));
	expect(
		newAlertPhrases.some((phrase) => holds(text, phrase)),
		`the trigger example contains one item for each new or one item per new: ${text}`,
	).toBe(true);
}

export const oldTriggerPhrase = 'starts the workflow as one item';
