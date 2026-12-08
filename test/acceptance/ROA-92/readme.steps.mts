// Step definitions for test/acceptance/ROA-92/readme.feature. See README.md in this directory.
// Every step of the feature is defined here. The checks are in checks.mts, which
// before-change.test.mts uses as well. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	credentialPart,
	expectAcceptedTrailingDotExample,
	expectEmailHostColon,
	expectNoBeforeTheseChecks,
	expectNoNotFollowedByPort,
	expectPortDigitsNothing,
	expectTrailingDotSentence,
	expectWholeContactSentence,
	readmeBlocks,
	type Block,
} from './checks.mts';

interface Roa92 {
	/** Every heading, paragraph and list item of the README. */
	blocks?: Block[];
	/** Whether the part on the credential is being read. */
	credential?: boolean;
}

interface State {
	roa92?: Roa92;
}

function ours(state: State): Roa92 {
	state.roa92 ??= {};
	return state.roa92;
}

/** The blocks of the README, once the part on the credential is being read. */
function credentialBlocks(state: State): Block[] {
	const { blocks, credential } = ours(state);
	expect(blocks, 'the README has been read').toBeDefined();
	expect(credential, 'the part on the credential is being read').toBe(true);
	return blocks as Block[];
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

When(step('a reviewer reads the part on the credential'), (state: State) => {
	const blocks = ours(state).blocks;
	expect(blocks, 'the README has been read').toBeDefined();
	credentialPart(blocks as Block[]);
	ours(state).credential = true;
});

// Criterion 1

Then(
	step(
		'it says that in a web address a ":" at the end of the host with digits or nothing after it is not part of the host, so a Contact such as "https://team.org:" is accepted, and that a ":" with anything else after it is refused',
	),
	(state: State) => {
		expectPortDigitsNothing(credentialBlocks(state));
	},
);

Then(step('it gives no Contact the node accepts as refused'), (state: State) => {
	expectNoNotFollowedByPort(credentialBlocks(state));
});

Then(step('it still says that an email address whose host holds a ":" is refused'), (state: State) => {
	expectEmailHostColon(credentialBlocks(state));
});

Then(step('no sentence or list item of that part contains "not followed by a port"'), (state: State) => {
	expectNoNotFollowedByPort(credentialBlocks(state));
});

Then(step('a sentence or list item of that part contains "port", "digits" and "nothing"'), (state: State) => {
	expectPortDigitsNothing(credentialBlocks(state));
});

// Criterion 2

Then(
	step(
		'it says that one dot at the end of a host is dropped before the checks of the host, the check of the reserved hosts among them, so "ops@team.org." is accepted',
	),
	(state: State) => {
		const blocks = credentialBlocks(state);
		expectTrailingDotSentence(blocks);
		expectAcceptedTrailingDotExample(blocks);
	},
);

Then(
	step("it says that MET's example contacts are compared with the whole Contact as written, apart from its letter case"),
	(state: State) => {
		expectWholeContactSentence(credentialBlocks(state));
	},
);

Then(
	step(
		"no sentence of that part says, or lets a reader take, that the dot is dropped before the comparison with MET's example contacts",
	),
	(state: State) => {
		expectNoBeforeTheseChecks(credentialBlocks(state));
	},
);

Then(step('no sentence or list item of that part contains "before these checks"'), (state: State) => {
	expectNoBeforeTheseChecks(credentialBlocks(state));
});

Then(step('a sentence of that part contains both "one dot at the end" and "host"'), (state: State) => {
	expectTrailingDotSentence(credentialBlocks(state));
});

Then(step('a sentence of that part contains both "example contacts" and "whole Contact"'), (state: State) => {
	expectWholeContactSentence(credentialBlocks(state));
});
