// Step definitions for test/acceptance/ROA-84/descriptions.feature and readme.feature. See
// README.md in this directory. Every step of both features is defined here. The checks are in
// checks.mts, which before-change.test.mts uses as well. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	descriptionOf,
	expectContains,
	expectEmptySimplifiedAndSelected,
	expectEveryNoItemsSentenceNamesBoth,
	expectForecastNowcastWind,
	expectFourItemsOnlyWithSimplified,
	expectHostDot,
	expectMessageWithTime,
	expectNo429TooEarly,
	expectNoSubseasonalWindSentence,
	expectNotContains,
	expectOneItemPerNewAlert,
	expectRawOneItem,
	expectRiskMatrixColourOptions,
	expectTimeInUtc,
	credentialHeading,
	emptyResultsHeading,
	joined,
	pausedMessage,
	readmeBlocks,
	sectionBlocks,
	sunEventsHeading,
	textBlocks,
	tooEarlyMessage,
	triggerHeading,
	triggerParameter,
	weatherOutputParameter,
	weatherParameter,
	type Block,
} from './checks.mts';

interface Roa84 {
	node?: 'weather' | 'trigger';
	resource?: string;
	operation?: string;
	parameter?: Record<string, unknown>;
	/** The text the steps that start with "it contains" or "it does not contain" read. */
	text?: string;
	/** Whether phrases are compared in the letter case given. */
	caseSensitive?: boolean;
	/** Every heading, paragraph and list item of the README. */
	blocks?: Block[];
	/** The paragraphs and list items of the part of the README being read. */
	part?: Block[];
}

interface State {
	roa84?: Roa84;
}

function ours(state: State): Roa84 {
	state.roa84 ??= {};
	return state.roa84;
}

function textOf(state: State): string {
	const text = ours(state).text;
	expect(text, 'a text has been read').toBeDefined();
	return text as string;
}

function parameterOf(state: State): Record<string, unknown> {
	const parameter = ours(state).parameter;
	expect(parameter, 'a parameter has been read').toBeDefined();
	return parameter as Record<string, unknown>;
}

function blocksOf(state: State): Block[] {
	const blocks = ours(state).blocks;
	expect(blocks, 'the README has been read').toBeDefined();
	return blocks as Block[];
}

function partOf(state: State): Block[] {
	const part = ours(state).part;
	expect(part, 'a part of the README has been read').toBeDefined();
	return part as Block[];
}

function quoted(list: string): string[] {
	return [...list.matchAll(/"([^"]*)"/g)].map((match) => match[1] as string);
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/** A step pattern that matches exactly the given step text. */
function step(text: string): RegExp {
	return new RegExp(`^${escapeRegExp(text)}$`);
}

// The nodes

Given(/^the MET Norway Weather node$/, (state: State) => {
	ours(state).node = 'weather';
});

Given(/^a MET Norway Weather node with Resource "([^"]*)" and Operation "([^"]*)"$/, (state: State, resource: string, operation: string) => {
	Object.assign(ours(state), { node: 'weather', resource, operation });
});

Given(/^a MET Norway Weather Alert Trigger$/, (state: State) => {
	ours(state).node = 'trigger';
});

When(/^the description of its (Output|Risk Matrix Colour|Offset) parameter is read$/, async (state: State, displayName: string) => {
	const roa84 = ours(state);
	let parameter: Record<string, unknown>;
	if (roa84.node === 'trigger') {
		parameter = await triggerParameter(displayName);
	} else if (roa84.resource === undefined || roa84.operation === undefined) {
		expect(displayName, 'the parameter read on the node without a resource').toBe('Output');
		parameter = await weatherOutputParameter();
	} else {
		parameter = await weatherParameter(roa84.resource, roa84.operation, displayName);
	}
	roa84.parameter = parameter;
	roa84.text = descriptionOf(parameter);
	roa84.caseSensitive = displayName === 'Offset';
});

Then(/^no sentence of it contains both "Subseasonal" and "coming from"$/, (state: State) => {
	expectNoSubseasonalWindSentence(textOf(state));
});

Then(
	step('it says that the wind direction of Forecast and Nowcast is the direction the wind is coming from'),
	(state: State) => {
		expectForecastNowcastWind(textOf(state));
	},
);

Then(
	step('the parameter still offers the options Any, Yellow, Orange and Red, with Any as the default and the values they have now'),
	(state: State) => {
		expectRiskMatrixColourOptions(parameterOf(state));
	},
);

// Any text read

Then(/^it contains ((?:"[^"]*"(?:, | and )?)+)$/, (state: State, list: string) => {
	expectContains(textOf(state), quoted(list), ours(state).caseSensitive === true);
});

Then(/^it does not contain ((?:"[^"]*"(?:, | and )?)+)$/, (state: State, list: string) => {
	expectNotContains(textOf(state), quoted(list), ours(state).caseSensitive === true);
});

// The README

Given(/^the README$/, (state: State) => {
	ours(state).blocks = readmeBlocks();
});

When(
	/^a reviewer reads (the part on stored responses|the part on empty results|the example for sun events|the part on the credential|the example for the weather alert trigger)$/,
	(state: State, part: string) => {
		const roa84 = ours(state);
		const blocks = blocksOf(state);
		const headings: Record<string, string> = {
			'the part on empty results': emptyResultsHeading,
			'the example for sun events': sunEventsHeading,
			'the part on the credential': credentialHeading,
			'the example for the weather alert trigger': triggerHeading,
		};
		const heading = headings[part];
		roa84.part = heading === undefined ? textBlocks(blocks) : sectionBlocks(blocks, heading);
		roa84.text = joined(roa84.part);
		roa84.caseSensitive = false;
	},
);

Then(
	step(
		'it gives "Requests to MET Norway are paused until <time>" as what an item gets during the pause after a 429 when the node holds no stored response for it',
	),
	(state: State) => {
		expectMessageWithTime(blocksOf(state), pausedMessage);
	},
);

Then(
	step(
		'it gives "MET Norway allows this request again at <time>" as what an item gets when its request is repeated before its allowed time and the node holds no stored body for it, such as within 60 seconds of a 502, 503 or 504',
	),
	(state: State) => {
		expectMessageWithTime(blocksOf(state), tooEarlyMessage);
	},
);

Then(step('no paragraph or list item that contains "429" contains "allows this request again"'), (state: State) => {
	expectNo429TooEarly(blocksOf(state));
});

Then(step('it says that <time> is in UTC, in the form YYYY-MM-DDTHH:MM:SSZ, such as 2026-12-08T10:15:00Z'), (state: State) => {
	expectTimeInUtc(blocksOf(state));
});

Then(
	step(
		'it says that an answer with no features or time steps, such as the alerts when none is active, gives no items in Simplified and in Selected Fields output',
	),
	(state: State) => {
		expectEmptySimplifiedAndSelected(blocksOf(state));
	},
);

Then(
	step('every sentence that contains "no items" and also "features", "time steps" or "alert" contains both "Simplified" and "Selected Fields"'),
	(state: State) => {
		expectEveryNoItemsSentenceNamesBoth(blocksOf(state));
	},
);

Then(step("it says that Raw output gives one item holding MET's answer"), (state: State) => {
	expectRawOneItem(partOf(state), 'the part on empty results');
});

Then(step('every sentence that contains "four items" also contains "Simplified"'), (state: State) => {
	expectFourItemsOnlyWithSimplified(blocksOf(state));
});

Then(step('the example says that Raw output gives one item'), (state: State) => {
	expectRawOneItem(partOf(state), 'the example for sun events');
});

Then(step('it says that the host of the email address or web address must contain a dot'), (state: State) => {
	expectContains(textOf(state), ['host', 'dot']);
});

Then(step('a sentence or list item of that part contains both "host" and "dot"'), (state: State) => {
	expectHostDot(blocksOf(state));
});

Then(
	step('it says that a poll that finds new alerts starts the workflow once, with one item for each new alert'),
	(state: State) => {
		expectContains(textOf(state), ['poll', 'workflow']);
	},
);

Then(step('it contains "one item for each new" or "one item per new"'), (state: State) => {
	expectOneItemPerNewAlert(blocksOf(state));
});
