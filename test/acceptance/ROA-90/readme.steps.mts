// Step definitions for test/acceptance/ROA-90/readme.feature. See README.md in this directory.
// Every step of the feature is defined here. The checks are in checks.mts, which
// before-change.test.mts uses as well. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	credentialPart,
	expect200MsInPart,
	expectEvery200MsBlockNamesExecutions,
	expectHostDot,
	expectHttpRequestNamed,
	expectLoggingNamed,
	expectLoggingSentence,
	expectNoAcceptWhenYouUse,
	expectNoLogsReachSentence,
	expectNoSemicolon,
	expectNoUseTheNodeOtherMeans,
	expectOneExecutionSpacing,
	expectOtherMeansStoreSentence,
	expectRefusedFormsListed,
	expectSameTimeExecutions,
	expectSharedPackageLimit,
	expectTermsLink,
	expectTermsQuotation,
	expectUserAgentNamed,
	readmeBlocks,
	termsPart,
	whatTheNodeDoesPart,
	type Block,
} from './checks.mts';

interface Roa90 {
	/** Every heading, paragraph and list item of the README. */
	blocks?: Block[];
	/** Which part of the README is being read. */
	part?: 'terms' | 'credential' | 'what the node does';
}

interface State {
	roa90?: Roa90;
}

function ours(state: State): Roa90 {
	state.roa90 ??= {};
	return state.roa90;
}

function blocksOf(state: State): Block[] {
	const blocks = ours(state).blocks;
	expect(blocks, 'the README has been read').toBeDefined();
	return blocks as Block[];
}

function expectPart(state: State, part: Roa90['part']): void {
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

When(step('a reviewer reads the part on the terms'), (state: State) => {
	termsPart(blocksOf(state));
	ours(state).part = 'terms';
});

When(step('a reviewer reads the part on the credential'), (state: State) => {
	credentialPart(blocksOf(state));
	ours(state).part = 'credential';
});

When(step('a reviewer reads the part on what the node does'), (state: State) => {
	whatTheNodeDoesPart(blocksOf(state));
	ours(state).part = 'what the node does';
});

// Criterion 1

Then(
	step("it says that MET's terms are to be read and accepted before the node is used, as the quotation says"),
	(state: State) => {
		expectPart(state, 'terms');
		expectTermsQuotation(blocksOf(state));
	},
);

Then(step('it does not contain "accept them when you use"'), (state: State) => {
	expectPart(state, 'terms');
	expectNoAcceptWhenYouUse(blocksOf(state));
});

Then(
	step(
		"it says that a request sent to MET Norway by other means, such as n8n's HTTP Request node, goes through none of the node's store, minimum intervals, pauses or spacing, and that MET's terms apply to it as well",
	),
	(state: State) => {
		expectPart(state, 'terms');
		expectHttpRequestNamed(blocksOf(state));
	},
);

Then(step('a sentence of that part contains both "other means" and "store"'), (state: State) => {
	expectPart(state, 'terms');
	expectOtherMeansStoreSentence(blocksOf(state));
});

Then(step('no sentence of the README contains both "use the node" and "other means"'), (state: State) => {
	expectNoUseTheNodeOtherMeans(blocksOf(state));
});

Then(
	step('it still links to "https://api.met.no/doc/TermsOfService" and holds the quotation of R-DOC-02 character for character'),
	(state: State) => {
		expectPart(state, 'terms');
		expectTermsLink(blocksOf(state));
		expectTermsQuotation(blocksOf(state));
	},
);

// Criterion 2

Then(step('it says that MET logs the IP address of the n8n server and the coordinates requested'), (state: State) => {
	expectPart(state, 'credential');
	expectLoggingNamed(blocksOf(state));
});

Then(
	step(
		'it says that MET reaches the operator through the Contact that the node sends in the User-Agent header, and does not give the logging as the reason',
	),
	(state: State) => {
		expectPart(state, 'credential');
		expectUserAgentNamed(blocksOf(state));
		expectNoLogsReachSentence(blocksOf(state));
	},
);

Then(step('a sentence of that part contains "logs", "IP address" and "coordinates"'), (state: State) => {
	expectPart(state, 'credential');
	expectLoggingSentence(blocksOf(state));
});

Then(step('no sentence of that part contains both "logs" and "reach"'), (state: State) => {
	expectPart(state, 'credential');
	expectNoLogsReachSentence(blocksOf(state));
});

// Criterion 3

Then(
	step('it says that the node sends the requests of one execution one at a time, at least 200 ms apart'),
	(state: State) => {
		expectPart(state, 'what the node does');
		expectOneExecutionSpacing(blocksOf(state));
	},
);

Then(
	step(
		'it says that executions of the node that run at the same time each keep their own spacing, so their requests are not spaced from each other',
	),
	(state: State) => {
		expectPart(state, 'what the node does');
		expectSameTimeExecutions(blocksOf(state));
	},
);

Then(step('a paragraph or list item of that part contains "200 ms"'), (state: State) => {
	expectPart(state, 'what the node does');
	expect200MsInPart(blocksOf(state));
});

Then(
	step('every paragraph or list item of the README that contains "200 ms" contains "one execution" and "same time"'),
	(state: State) => {
		expectEvery200MsBlockNamesExecutions(blocksOf(state));
	},
);

Then(
	step(
		'it still says that MET does not state how its limit of 20 requests a second applies to a package shared by many installations',
	),
	(state: State) => {
		expectPart(state, 'what the node does');
		expectSharedPackageLimit(blocksOf(state));
	},
);

// Criterion 4

Then(step('the README holds no semicolon anywhere'), () => {
	expectNoSemicolon();
});

Then(step('the part still lists every form of Contact the node refuses, as it does now'), (state: State) => {
	expectPart(state, 'credential');
	expectRefusedFormsListed(blocksOf(state));
});

Then(step('a sentence or list item of that part contains both "host" and "dot"'), (state: State) => {
	expectPart(state, 'credential');
	expectHostDot(blocksOf(state));
});
