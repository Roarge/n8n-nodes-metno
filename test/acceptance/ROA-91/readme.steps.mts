// Step definitions for test/acceptance/ROA-91/readme.feature. See README.md in this directory.
// Every step of the feature is defined here. The checks are in checks.mts, which
// before-change.test.mts uses as well. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	credentialPart,
	expectAnyLetterCase,
	expectAuthorityOutsideQuotation,
	expectCredentialUnitHolding,
	expectEvery200MsBlockNamesExecutions,
	expectEveryRefusalNamed,
	expectHostDot,
	expectMessageAndDescription,
	expectMessageInLetterCase,
	expectNoOneExecutionSpacing,
	expectNoReadAndAccept,
	expectOneForm,
	expectOneRunLoopBlock,
	expectOneRunSpacing,
	expectRefusedFormsListed,
	expectRunsInOneExecution,
	expectSameTimeExecutions,
	expectSharedPackageLimit,
	expectTermsLink,
	expectTermsQuotation,
	readmeBlocks,
	refusedList,
	termsPart,
	whatTheNodeDoesPart,
	type Block,
} from './checks.mts';

interface Roa91 {
	/** Every heading, paragraph and list item of the README. */
	blocks?: Block[];
	/** Which part of the README is being read. */
	part?: 'terms' | 'credential' | 'refused list' | 'what the node does';
}

interface State {
	roa91?: Roa91;
}

function ours(state: State): Roa91 {
	state.roa91 ??= {};
	return state.roa91;
}

function blocksOf(state: State): Block[] {
	const blocks = ours(state).blocks;
	expect(blocks, 'the README has been read').toBeDefined();
	return blocks as Block[];
}

function expectPart(state: State, part: Roa91['part']): void {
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

When(step('a reviewer reads the part on the credential'), (state: State) => {
	credentialPart(blocksOf(state));
	ours(state).part = 'credential';
});

When(step('a reviewer reads the list of refused contacts'), (state: State) => {
	refusedList(blocksOf(state));
	ours(state).part = 'refused list';
});

When(step('a reviewer reads the part on the terms'), (state: State) => {
	termsPart(blocksOf(state));
	ours(state).part = 'terms';
});

When(step('a reviewer reads the part on what the node does'), (state: State) => {
	whatTheNodeDoesPart(blocksOf(state));
	ours(state).part = 'what the node does';
});

// Criterion 1

Then(
	step(
		'it names, in words a user understands, every kind of Contact that checkContact refuses, as this issue lists them, and gives no Contact the node accepts as refused',
	),
	(state: State) => {
		expectPart(state, 'credential');
		expectEveryRefusalNamed(blocksOf(state));
	},
);

Then(
	step("it says that MET's example contacts, MyTestApp, mozilla and the generic client names are refused in any letter case"),
	(state: State) => {
		expectPart(state, 'credential');
		expectAnyLetterCase(blocksOf(state));
	},
);

Then(
	step(
		'it gives "The Contact in the MET Norway Weather API credential cannot be used" as the message of the error the node stops with, and "Enter an email address or a web address where MET Norway can reach whoever runs this n8n instance." as its description',
	),
	(state: State) => {
		expectPart(state, 'credential');
		expectMessageAndDescription(blocksOf(state));
	},
);

Then(
	step('the part contains "The Contact in the MET Norway Weather API credential cannot be used" in that letter case'),
	(state: State) => {
		expectPart(state, 'credential');
		expectMessageInLetterCase(blocksOf(state));
	},
);

Then(/^a sentence or list item of that part contains "([^"]+)"$/, (state: State, phrase: string) => {
	expectPart(state, 'credential');
	expectCredentialUnitHolding(blocksOf(state), [phrase]);
});

Then(
	/^a sentence or list item of that part contains both "([^"]+)" and "([^"]+)"$/,
	(state: State, first: string, second: string) => {
		expectPart(state, 'credential');
		expectCredentialUnitHolding(blocksOf(state), [first, second]);
	},
);

Then(
	step(
		'the part still lists every form of Contact it lists now, and a sentence or list item of it still contains both "host" and "dot"',
	),
	(state: State) => {
		expectPart(state, 'credential');
		expectRefusedFormsListed(blocksOf(state));
		expectHostDot(blocksOf(state));
	},
);

// Criterion 2

Then(
	step(
		'every item of it is a sentence of its own, or every item of it is a part of the sentence that introduces the list',
	),
	(state: State) => {
		expectPart(state, 'refused list');
		expectOneForm(blocksOf(state));
	},
);

Then(
	step(
		'either every item of it begins with a capital letter and ends with a full stop, or every item of it begins with a lower-case letter, is one sentence, and ends with a full stop only when it is the last item',
	),
	(state: State) => {
		expectPart(state, 'refused list');
		expectOneForm(blocksOf(state));
	},
);

// Criterion 3

Then(
	step(
		"it says, outside the quotation, that MET's terms are to be read, understood and accepted by a human in authority before the node is used, in the quotation's words",
	),
	(state: State) => {
		expectPart(state, 'terms');
		expectAuthorityOutsideQuotation(blocksOf(state));
	},
);

Then(step('it adds no reading of who counts as a human in authority'), (state: State) => {
	expectPart(state, 'terms');
	expectTermsQuotation(blocksOf(state));
});

Then(step('no sentence of that part contains "you must read and accept them"'), (state: State) => {
	expectPart(state, 'terms');
	expectNoReadAndAccept(blocksOf(state));
});

Then(
	step('a paragraph of that part other than the one that holds the quotation contains "authority"'),
	(state: State) => {
		expectPart(state, 'terms');
		expectAuthorityOutsideQuotation(blocksOf(state));
	},
);

Then(
	step('it still links to "https://api.met.no/doc/TermsOfService" and holds the quotation of R-DOC-02 character for character'),
	(state: State) => {
		expectPart(state, 'terms');
		expectTermsLink(blocksOf(state));
		expectTermsQuotation(blocksOf(state));
	},
);

// Criterion 4

Then(step('it says that a node sends the requests of one run one at a time, at least 200 ms apart'), (state: State) => {
	expectPart(state, 'what the node does');
	expectOneRunSpacing(blocksOf(state));
});

Then(
	step(
		'it says that within one execution two MET Norway Weather nodes, or the runs of one node that runs several times, as in a loop, each keep their own spacing, so nothing holds the requests of one run 200 ms from those of another',
	),
	(state: State) => {
		expectPart(state, 'what the node does');
		expectRunsInOneExecution(blocksOf(state));
	},
);

Then(
	step(
		'it still says that executions of the node that run at the same time each keep their own spacing, so their requests are not spaced from each other',
	),
	(state: State) => {
		expectPart(state, 'what the node does');
		expectSameTimeExecutions(blocksOf(state));
	},
);

Then(step('no sentence of the README contains both "200 ms" and "requests of one execution"'), (state: State) => {
	expectNoOneExecutionSpacing(blocksOf(state));
});

Then(step('a paragraph or list item of that part contains "200 ms", "one run" and "loop"'), (state: State) => {
	expectPart(state, 'what the node does');
	expectOneRunLoopBlock(blocksOf(state));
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
