// Step definitions for test/acceptance/ROA-85/limits.feature (R-CA-08, R-CA-10, R-CA-12, R-CA-13).
// See README.md in this directory. The node is run through the session of harness.mts. A run that
// a step asks for is carried out at once, except a Weather Alert run, which waits for the next step
// so that "MET answers with the recorded response" can give the answer first.

import { Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	alertSettings,
	expectAllSucceeded,
	expectFromStore,
	expectIfModifiedSince,
	expectInputError,
	expectRequests,
	forecastItems,
	forecastSettings,
	largeAnswer,
	notModifiedAnswer,
	ordinaryAnswer,
	outputItems,
	preLimitsStaticData,
	preLimitsTable,
	recordedAnswer,
	scenarioTimeoutMs,
	WeatherSession,
	type Responder,
	type Run,
	type Settings,
} from './harness.mts';

// The scenario with 200 URLs of large bodies takes several seconds of real time, more than vitest's
// default of 5 seconds for a test. The limit is read when the scenarios are collected, after this
// file has run. Vitest resets it after the feature file.
vi.setConfig({ testTimeout: scenarioTimeoutMs });

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';
// Real time a step may take. A run of 199 items does real work for each.
const stepTimeoutMs = 60_000;

// A Weather Alert run asked for and not yet carried out.
interface Prepared {
	items: Settings[];
	at: string;
}

interface Roa85 {
	session: WeatherSession;
	alertId?: string;
	prepared?: Prepared;
}

interface State {
	roa85?: Roa85;
	config: { stepTimeout: number };
}

function stateOf(state: State): Roa85 {
	state.config.stepTimeout = stepTimeoutMs;
	state.roa85 ??= { session: new WeatherSession() };
	return state.roa85;
}

// Carries out the Weather Alert run asked for, if any, with the ordinary answer.
async function flush(roa85: Roa85): Promise<void> {
	const prepared = roa85.prepared;
	if (prepared !== undefined) {
		roa85.prepared = undefined;
		await roa85.session.run(prepared.items, prepared.at, ordinaryAnswer);
	}
}

async function runNow(roa85: Roa85, items: Settings[], at: string, responder: Responder = ordinaryAnswer): Promise<void> {
	await flush(roa85);
	await roa85.session.run(items, at, responder);
}

async function lastRun(roa85: Roa85): Promise<Run> {
	await flush(roa85);
	return roa85.session.last();
}

// Given

Given('a Forecast node with an empty store', (state: State) => {
	stateOf(state).session.staticData = '{}';
});

Given('a MET Norway Weather node with an empty store', (state: State) => {
	stateOf(state).session.staticData = '{}';
});

Given('a Forecast node whose static data holds the three entries of the table', (state: State) => {
	stateOf(state).session.staticData = preLimitsStaticData(preLimitsTable, 300_000);
});

// When: Forecast runs

When(
	new RegExp(`^it runs at ${instant} (?:as a Forecast node )?with Latitude ${number}$`),
	async (state: State, at: string, latitude: string) => {
		await runNow(stateOf(state), [forecastSettings(latitude)], at);
	},
);

When(
	new RegExp(
		`^it runs at ${instant} (?:as a Forecast node )?with (\\d+) input items, Latitude ${number} to ${number} in steps of ${number}$`,
	),
	async (state: State, at: string, count: string, first: string, last: string, step: string) => {
		await runNow(stateOf(state), forecastItems(Number(count), first, last, step), at);
	},
);

When(
	new RegExp(
		`^it runs at ${instant} with (\\d+) input items, Latitude ${number} to ${number} in steps of ${number}, and MET answers each with a body of ([0-9]+) bytes$`,
	),
	async (state: State, at: string, count: string, first: string, last: string, step: string, size: string) => {
		await runNow(stateOf(state), forecastItems(Number(count), first, last, step), at, largeAnswer(Number(size)));
	},
);

When(
	new RegExp(`^it runs at ${instant} with Latitude ${number} and MET answers with a body of ([0-9]+) bytes$`),
	async (state: State, at: string, latitude: string, size: string) => {
		await runNow(stateOf(state), [forecastSettings(latitude)], at, largeAnswer(Number(size)));
	},
);

When(
	new RegExp(`^it runs at ${instant} with Latitude ${number} and MET answers with a 304$`),
	async (state: State, at: string, latitude: string) => {
		await runNow(stateOf(state), [forecastSettings(latitude)], at, notModifiedAnswer);
	},
);

// When: Weather Alert runs

When(
	new RegExp(`^it runs at ${instant} with Resource "Weather Alert", Operation "Get" and the id "([^"]+)"$`),
	async (state: State, at: string, id: string) => {
		const roa85 = stateOf(state);
		await flush(roa85);
		roa85.alertId = id;
		roa85.prepared = { items: [alertSettings(id)], at };
	},
);

When(
	new RegExp(`^it runs at ${instant} with Resource "Weather Alert", Operation "Get" and the same id$`),
	async (state: State, at: string) => {
		const roa85 = stateOf(state);
		expect(roa85.alertId, 'an earlier step named the alert id').toBeDefined();
		await runNow(roa85, [alertSettings(roa85.alertId as string)], at);
	},
);

When(/^MET answers with the recorded response ([a-z0-9-]+)$/, async (state: State, recording: string) => {
	const roa85 = stateOf(state);
	const prepared = roa85.prepared;
	expect(prepared, 'there is no run for MET to answer').toBeDefined();
	roa85.prepared = undefined;
	const run = await roa85.session.run((prepared as Prepared).items, (prepared as Prepared).at, recordedAnswer(recording));
	expectRequests(run, 1);
	outputItems(run);
});

// Then

Then('no request is sent', async (state: State) => {
	expectRequests(await lastRun(stateOf(state)), 0);
});

Then('one request is sent', async (state: State) => {
	expectRequests(await lastRun(stateOf(state)), 1);
});

Then(/^one request is sent, with If-Modified-Since "([^"]*)"$/, async (state: State, value: string) => {
	expectIfModifiedSince(await lastRun(stateOf(state)), value);
});

Then("the item's source.fromStore is true", async (state: State) => {
	expectFromStore(await lastRun(stateOf(state)));
});

Then("no request is sent and the item's source.fromStore is true", async (state: State) => {
	const run = await lastRun(stateOf(state));
	expectRequests(run, 0);
	expectFromStore(run);
});

Then(/^(\d+) requests have been sent$/, async (state: State, requests: string) => {
	const roa85 = stateOf(state);
	await flush(roa85);
	expectAllSucceeded(roa85.session);
	expect(roa85.session.requestsSent(), 'requests sent in the scenario').toBe(Number(requests));
});

Then(/^(\d+) requests have been sent and (\d+) bodies are stored$/, async (state: State, requests: string, bodies: string) => {
	const roa85 = stateOf(state);
	await flush(roa85);
	expectAllSucceeded(roa85.session);
	expect(roa85.session.requestsSent(), 'requests sent in the scenario').toBe(Number(requests));
	expect((await roa85.session.storedBodies()).length, 'bodies in the store').toBe(Number(bodies));
});

Then(/^the item fails with an input error whose message is "([^"]*)"$/, async (state: State, message: string) => {
	expectInputError(await lastRun(stateOf(state)), message);
});
