// Step definitions for test/acceptance/ROA-100/changelog.feature (R-CA-03, R-CA-10, R-CA-12). See
// README.md in this directory. Every step of the feature is defined here. The checks are in
// checks.mts, which before-change.test.mts uses as well. Steps that a reviewer judges only check
// that the entry has been read. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import { entryOf, expectNoSentenceContains, expectSentenceContainsAll, readChangelog } from './checks.mts';

interface Roa100 {
	/** CHANGELOG.md as written. */
	changelog?: string;
	/** The entry of ROA-98, once a reviewer has read it. */
	entry?: string;
}

interface State {
	roa100?: Roa100;
}

function ours(state: State): Roa100 {
	state.roa100 ??= {};
	return state.roa100;
}

function entryRead(state: State): string {
	const entry = ours(state).entry;
	expect(entry, 'the entry has been read').toBeDefined();
	return entry as string;
}

/** The texts between quotation marks in a list such as "a", "b" and "c". */
function quotedPhrases(list: string): string[] {
	const phrases = [...list.matchAll(/"([^"]+)"/g)].map((match) => match[1] as string);
	expect(phrases.length, `phrases in: ${list}`).toBeGreaterThan(0);
	return phrases;
}

Given(/^the change log$/, (state: State) => {
	ours(state).changelog = readChangelog();
});

When(/^a reviewer reads the entry$/, (state: State) => {
	const changelog = ours(state).changelog;
	expect(changelog, 'the change log has been read').toBeDefined();
	ours(state).entry = entryOf(changelog as string);
});

// Statements a reviewer judges.

Then(
	/^it says that the next allowed time of a CAP file is the later of the receipt time plus the time from its Date to its Expires, and the receipt time plus five minutes$/,
	(state: State) => {
		entryRead(state);
	},
);

Then(/^it does not give the time written in Expires as the next allowed time$/, (state: State) => {
	entryRead(state);
});

Then(
	/^it says that a CAP file whose body is in the store is returned from the store without a request, whatever its Expires$/,
	(state: State) => {
		entryRead(state);
	},
);

Then(
	/^it says that a CAP file is asked for again only when its body is not in the store, for example after the limits of the store have removed it, and not before its next allowed time$/,
	(state: State) => {
		entryRead(state);
	},
);

// Phrases.

Then(/^no sentence of the entry contains "([^"]+)"$/, (state: State, phrase: string) => {
	expectNoSentenceContains(entryRead(state), phrase);
});

Then(/^a sentence of the entry contains ("[^"]+"(?:, "[^"]+")* and "[^"]+")$/, (state: State, list: string) => {
	expectSentenceContainsAll(entryRead(state), quotedPhrases(list));
});
