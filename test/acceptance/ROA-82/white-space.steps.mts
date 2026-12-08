// Step definitions for test/acceptance/ROA-82/white-space.feature. See README.md in this
// directory. Every step of the feature is defined here, so a definition of the same text elsewhere
// does not run for these scenarios. The node runs through ../ROA-78/harness.mts and the trigger
// through ../ROA-80/harness.mts. Nothing here reaches the network.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import { recordedAnswer as recordedTriggerAnswer } from '../ROA-34/harness.mts';
import {
	expectItemCount,
	expectRequests,
	expectUnreadable,
	expectUnreadableItem,
	recordedAnswer as recordedNodeAnswer,
	releaseClock,
	runNode,
	setClock,
	type Answer,
	type RunResult,
} from '../ROA-78/harness.mts';
import {
	emitted,
	expectIfModifiedSince,
	expectNewItems,
	expectNothingAfterError,
	expectRaised,
	expectRequestCount,
	TriggerSession,
	unreadable,
} from '../ROA-80/harness.mts';
import { expectNodeRequestWithoutIms, forecast, whiteSpaceAnswer } from './harness.mts';

const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';

interface NodeScenario {
	continueOnFail: boolean;
	output?: string;
	answer?: Answer;
	/** The node's static data as JSON text, kept from one execution to the next. */
	staticData: string;
	result?: RunResult;
	clockSet: boolean;
}

interface Roa82 {
	node: NodeScenario;
	trigger?: TriggerSession;
}

interface State {
	roa82?: Roa82;
}

function roa82Of(state: State): Roa82 {
	state.roa82 ??= { node: { continueOnFail: false, staticData: '{}', clockSet: false } };
	return state.roa82;
}

function nodeOf(state: State): NodeScenario {
	return roa82Of(state).node;
}

function nodeResultOf(state: State): RunResult {
	const result = nodeOf(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

function sessionOf(state: State): TriggerSession {
	const session = roa82Of(state).trigger;
	expect(session, 'the scenario has no trigger').toBeDefined();
	return session as TriggerSession;
}

// Runs the node once in a new execution with the static data kept so far, and keeps what the run
// leaves in it, whether the run failed or not.
async function runOnce(state: State): Promise<RunResult> {
	const node = nodeOf(state);
	expect(node.output, 'the node is set up').toBeDefined();
	expect(node.answer, 'MET has an answer').toBeDefined();
	const result = await runNode({
		...forecast,
		output: node.output as string,
		answer: node.answer as Answer,
		continueOnFail: node.continueOnFail,
		staticData: node.staticData,
	});
	node.staticData = result.staticData;
	node.result = result;
	return result;
}

After(async (state: State) => {
	state.roa82?.trigger?.end();
	if (state.roa82?.node.clockSet === true) {
		releaseClock();
	}
});

// The node

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	nodeOf(state).continueOnFail = setting === 'on';
});

Given(/^a MET Norway Weather node with its settings and Output "([^"]+)"$/, (state: State, output: string) => {
	nodeOf(state).output = output;
});

Given(
	/^the node has run once, failed with the unreadable answer, and its static data was kept$/,
	async (state: State) => {
		expectUnreadable(await runOnce(state), 'the first run');
	},
);

When(/^the node runs for one input item$/, async (state: State) => {
	await runOnce(state);
});

// The run of the new execution starts when MET's answer to it is given, in the next step. The
// node gets that answer only if it sends a request.
When(
	new RegExp(`^the clock reads ${instant} and the node runs again in a new execution with the same settings$`),
	(state: State, at: string) => {
		const node = nodeOf(state);
		node.clockSet = true;
		setClock(at);
		node.answer = undefined;
		node.result = undefined;
	},
);

When(/^MET answers that request with (test\/fixtures\/\S+\.json)$/, async (state: State, file: string) => {
	nodeOf(state).answer = recordedNodeAnswer(file);
	await runOnce(state);
});

Then(/^the item fails with the unreadable answer$/, (state: State) => {
	expectUnreadable(nodeResultOf(state), 'the node');
});

Then(
	/^the node outputs exactly one item, \{"error": "MET Norway sent a response that could not be read"\}, paired with input item 0$/,
	(state: State) => {
		expectUnreadableItem(nodeResultOf(state), 'the node');
	},
);

Then(/^the node outputs (\d+) items$/, (state: State, count: string) => {
	expectItemCount(nodeResultOf(state), Number(count), 'the node');
});

// The trigger

Given(/^a MET Norway Weather Alert Trigger with (.+)$/, (state: State, settings: string) => {
	const roa82 = roa82Of(state);
	roa82.trigger?.end();
	roa82.trigger = new TriggerSession(settings);
});

Given(new RegExp(`^its first poll at ${instant} was answered with (\\S+)$`), async (state: State, at: string, file: string) => {
	await sessionOf(state).earlierPoll(at, file);
});

Given(/^MET answers with the recorded response (\S+)$/, (state: State, file: string) => {
	sessionOf(state).answerWith(recordedTriggerAnswer(file), file);
});

When('n8n polls the trigger', async (state: State) => {
	await sessionOf(state).poll();
});

When(/^the trigger runs in manual mode(?: again)?$/, async (state: State) => {
	await sessionOf(state).manual();
});

Then(/^the (?:poll|run) raises the unreadable answer$/, (state: State) => {
	expectRaised(sessionOf(state).lastRun(), 'an API error', unreadable, 'temporarily-unavailable');
});

Then('the trigger emits nothing', (state: State) => {
	expectNothingAfterError(sessionOf(state).lastRun());
});

Then(/^the request carries If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), value);
});

Then(
	/^the trigger emits exactly the (\d+) items whose ids are not in (\S+)$/,
	(state: State, count: string, earlier: string) => {
		const session = sessionOf(state);
		expect(session.answerFile, 'the answer of the poll is a recorded file').toBeDefined();
		expectNewItems(session.lastRun(), Number(count), session.answerFile as string, earlier);
	},
);

Then(
	/^it returns (\d+) items? with id "([^"]*)" and sample (true|false)$/,
	(state: State, count: string, id: string, sample: string) => {
		const found = emitted(sessionOf(state).lastRun());
		expect(found.length, 'items returned').toBe(Number(count));
		expect(found[0]?.json.id, 'the id of the item').toBe(id);
		expect(found[0]?.json.sample, 'the sample field of the item').toBe(sample === 'true');
	},
);

// Shared by the node and the trigger: the scenario with a trigger uses the trigger.

Given(new RegExp(`^the clock reads ${instant}$`), (state: State, at: string) => {
	const roa82 = roa82Of(state);
	if (roa82.trigger !== undefined) {
		roa82.trigger.setClock(at);
	} else {
		roa82.node.clockSet = true;
		setClock(at);
	}
});

Given(/^MET answers with (a single space|a single line feed)$/, (state: State, name: string) => {
	const roa82 = roa82Of(state);
	if (roa82.trigger !== undefined) {
		roa82.trigger.answerWith(whiteSpaceAnswer(name));
	} else {
		roa82.node.answer = whiteSpaceAnswer(name);
	}
});

Then('exactly one request is sent', (state: State) => {
	const roa82 = roa82Of(state);
	if (roa82.trigger !== undefined) {
		expectRequestCount(roa82.trigger.lastRun(), 1);
	} else {
		expectRequests(nodeResultOf(state), 1, 'the node');
	}
});

Then('exactly one request is sent, with no If-Modified-Since header', (state: State) => {
	const roa82 = roa82Of(state);
	if (roa82.trigger !== undefined) {
		expectIfModifiedSince(roa82.trigger.lastRun(), undefined);
	} else {
		expectNodeRequestWithoutIms(nodeResultOf(state), 'the node');
	}
});
