// Step definitions for test/acceptance/ROA-72/empty-body.feature (R-REQ-02, R-CA-07, R-CA-08).
// See README.md in this directory for what the tests rely on. Every step of the feature file is
// defined here. The node is run with the harness of this directory. Nothing here reaches the network.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	addNode,
	answerRequest,
	closeSession,
	emptyEncodedAnswer,
	entryFor,
	expectFinished,
	expectIsoInstant,
	expectNoFailure,
	expectOneRequestWithIfModifiedSince,
	expectStoredInstant,
	finishRun,
	fixtureMeta,
	itemSource,
	landOverviewUrl,
	lastRun,
	newSession,
	nodeNamed,
	onlyItem,
	outputItems,
	parsedFixture,
	recordedAnswer,
	recordedEmptyAnswer,
	setClock,
	startRun,
	type Session,
} from './harness.mts';

const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';
const fixtureFile = '((?:test/fixtures/[a-z]+/)?[a-z0-9-]+\\.json)';
const nodeName = 'MET Norway Weather';

interface State {
	roa72?: Session;
}

function sessionOf(state: State): Session {
	state.roa72 ??= newSession();
	return state.roa72;
}

After(async (state: State) => {
	if (state.roa72 !== undefined) {
		await closeSession(state.roa72);
	}
});

// Given

Given(
	/^a MET Norway Weather node with Resource "Text Forecast", Forecast Type "([^"]+)" and Output "([^"]+)"$/,
	(state: State, forecastType: string, output: string) => {
		addNode(sessionOf(state), nodeName, {
			Resource: 'Text Forecast',
			'Forecast Type': forecastType,
			Output: output,
		});
	},
);

Given(
	/^a MET Norway Weather node with Resource "Weather Alert", Operation "([^"]+)", Language "([^"]+)", Geographic Domain "([^"]+)" and Output "([^"]+)"$/,
	(state: State, operation: string, language: string, domain: string, output: string) => {
		addNode(sessionOf(state), nodeName, {
			Resource: 'Weather Alert',
			Operation: operation,
			Language: language,
			'Geographic Domain': domain,
			Output: output,
		});
	},
);

Given(new RegExp(`^the node ran at ${instant} with an empty store$`), async (state: State, at: string) => {
	const session = sessionOf(state);
	const node = nodeNamed(session, nodeName);
	node.staticData = '{}';
	setClock(session, at);
	await startRun(session, node);
});

Given(new RegExp(`^MET answered that request with ${fixtureFile}$`), async (state: State, file: string) => {
	const run = lastRun(sessionOf(state));
	await answerRequest(run, recordedAnswer(file));
	expectFinished(run);
});

Given(new RegExp(`^the clock reads ${instant}$`), (state: State, at: string) => {
	setClock(sessionOf(state), at);
});

Given(
	/^MET answers with status 200, content-type "([^"]+)", content-encoding "([^"]+)" and an empty body$/,
	(state: State, contentType: string, encoding: string) => {
		sessionOf(state).preset = emptyEncodedAnswer(contentType, encoding);
	},
);

// When

When('the node runs again with the same parameters', async (state: State) => {
	const session = sessionOf(state);
	await startRun(session, nodeNamed(session, nodeName));
});

When('the node runs for one input item', async (state: State) => {
	const session = sessionOf(state);
	const run = await startRun(session, nodeNamed(session, nodeName));
	await finishRun(run);
});

When(
	/^MET answers with status 304, an empty body and the response headers of ((?:test\/fixtures\/[a-z]+\/)?[a-z0-9-]+\.meta\.json), content-encoding "([^"]+)" included$/,
	async (state: State, metaFile: string, encoding: string) => {
		const meta = fixtureMeta(metaFile);
		expect(meta.response.status, `the recorded status of ${metaFile}`).toBe(304);
		expect(meta.response.headers['content-encoding'], `the recorded content-encoding of ${metaFile}`).toBe(encoding);
		await answerRequest(lastRun(sessionOf(state)), recordedEmptyAnswer(metaFile));
	},
);

// Then

Then(/^one request is sent, with the header If-Modified-Since "([^"]+)"$/, (state: State, value: string) => {
	expectOneRequestWithIfModifiedSince(lastRun(sessionOf(state)), value);
});

Then('the node outputs one item and does not fail', (state: State) => {
	onlyItem(lastRun(sessionOf(state)));
});

Then(new RegExp(`^the item's data has the same content as ${fixtureFile}$`), (state: State, file: string) => {
	expect(onlyItem(lastRun(sessionOf(state))).data, 'the data of the item').toStrictEqual(parsedFixture(file));
});

Then(/^the item's source\.fromStore is (true|false)$/, (state: State, value: string) => {
	expect(itemSource(lastRun(sessionOf(state))).fromStore, 'source.fromStore').toBe(value === 'true');
});

Then(new RegExp(`^the item's source\\.fetchedAt is "${instant}"$`), (state: State, at: string) => {
	expectIsoInstant(itemSource(lastRun(sessionOf(state))).fetchedAt, at, 'source.fetchedAt');
});

Then(new RegExp(`^the item's source\\.revalidatedAt is "${instant}"$`), (state: State, at: string) => {
	expectIsoInstant(itemSource(lastRun(sessionOf(state))).revalidatedAt, at, 'source.revalidatedAt');
});

Then(/^the item's source\.lastModified is "([^"]*)"$/, (state: State, value: string) => {
	expect(itemSource(lastRun(sessionOf(state))).lastModified, 'source.lastModified').toBe(value);
});

Then(
	new RegExp(`^the store entry for the URL holds the next allowed time ${instant}$`),
	async (state: State, at: string) => {
		const entry = await entryFor(nodeNamed(sessionOf(state), nodeName), landOverviewUrl);
		expectStoredInstant(entry.nextAllowedAt, at, 'the next allowed time');
	},
);

Then('the node outputs no items', (state: State) => {
	expect(outputItems(lastRun(sessionOf(state))).length, 'number of output items').toBe(0);
});

Then('the item does not fail', (state: State) => {
	expectNoFailure(lastRun(sessionOf(state)));
});
