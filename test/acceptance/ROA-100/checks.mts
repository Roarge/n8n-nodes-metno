// Test support for the ROA-100 acceptance tests. It is not a test file. See README.md in this
// directory. It reads CHANGELOG.md, finds the entry of ROA-98, splits it into sentences as the
// issue defines them, and holds the checks that both the step definitions and
// before-change.test.mts use. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';

const changelogPath = fileURLToPath(new URL('../../../CHANGELOG.md', import.meta.url));

/** CHANGELOG.md as written. */
export function readChangelog(): string {
	return readFileSync(changelogPath, 'utf8');
}

/**
 * The list items of a Markdown text, backticks and asterisks removed and every run of white space
 * made one space. A list item starts at a line whose first characters, after any indent, are `-`,
 * `*` or `+` and a space, or digits, a full stop and a space, and runs to the next such line, the
 * next heading or the next blank line.
 */
export function listItemsOf(markdown: string): string[] {
	const items: string[] = [];
	let current: string[] | undefined;
	const close = (): void => {
		if (current) items.push(current.join(' '));
		current = undefined;
	};
	for (const line of markdown.split(/\r?\n/)) {
		const start = /^\s*(?:[-*+]|\d+\.)\s+(.*)$/.exec(line);
		if (start) {
			close();
			current = [start[1] ?? ''];
		} else if (line.trim() === '' || /^\s*#/.test(line)) {
			close();
		} else if (current) {
			current.push(line);
		}
	}
	close();
	return items.map((item) => item.replace(/[`*]/g, '').replace(/\s+/g, ' ').trim());
}

/** The one list item of the change log that contains ROA-98, read as listItemsOf reads it. */
export function entryOf(markdown: string): string {
	const entries = listItemsOf(markdown).filter((item) => item.includes('ROA-98'));
	expect(entries.length, 'list items of the change log that contain ROA-98').toBe(1);
	return entries[0] as string;
}

/** The entry of ROA-98 in CHANGELOG.md as it stands. */
export function changelogEntry(): string {
	return entryOf(readChangelog());
}

const egMark = '\u0000EG\u0000';

/**
 * The sentences of a text. A sentence ends with ". ", "? " or "! ", or at the end of the text, and
 * "e.g." does not end one.
 */
export function sentencesOf(text: string): string[] {
	const flat = text.replace(/\s+/g, ' ').trim().replace(/e\.g\./gi, (found) => found.replace(/\./g, egMark));
	return flat
		.split(/(?<=[.?!]) /)
		.map((sentence) => sentence.split(egMark).join('.').trim())
		.filter((sentence) => sentence.length > 0);
}

/** Whether text contains phrase, in any letter case. */
function holds(text: string, phrase: string): boolean {
	return text.toLowerCase().includes(phrase.toLowerCase());
}

/** Fails, naming the sentences of the entry that contain the phrase. */
export function expectNoSentenceContains(entry: string, phrase: string): void {
	const found = sentencesOf(entry).filter((sentence) => holds(sentence, phrase));
	expect(found, `sentences of the entry that contain "${phrase}"`).toEqual([]);
}

/** Fails unless some sentence of the entry contains every phrase. */
export function expectSentenceContainsAll(entry: string, phrases: string[]): void {
	const found = sentencesOf(entry).filter((sentence) => phrases.every((phrase) => holds(sentence, phrase)));
	expect(found.length, `sentences of the entry that contain ${phrases.map((p) => `"${p}"`).join(', ')}: ${entry}`).toBeGreaterThan(0);
}

// The phrases of the scenarios

/** Criterion 1: the phrases the scenario gives. */
export function expectNextAllowedTimePhrases(entry: string): void {
	expectNoSentenceContains(entry, 'later of Expires');
	expectSentenceContainsAll(entry, ['receipt', 'Date', 'Expires']);
}

/** Criterion 2: the phrases the scenario gives. */
export function expectStoredCapFilePhrases(entry: string): void {
	expectNoSentenceContains(entry, 'asked for again at its Expires');
	expectSentenceContainsAll(entry, ['store', 'body', 'again']);
}
