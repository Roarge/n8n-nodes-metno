// Step definitions for test/acceptance/ROA-104/units.feature (R-OUT-03, R-OUT-08, R-AQ-03,
// R-TD-04). See README.md in this directory. Every step of the feature is defined here, so a
// definition of the same text in a shared directory does not run for these scenarios. The node is
// run by harness.mts. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import { repoFile } from '../ROA-11/package-loader.mts';
import {
	expectKeys,
	expectNoKey,
	expectUnits,
	forecastNode,
	itemsNamed,
	namesOf,
	runNode,
	settingsOf,
	type Json,
	type NodeSetup,
} from './harness.mts';

interface Roa104 {
	setup?: NodeSetup;
	output?: string;
	fields?: string[];
	recording?: string;
	items?: Json[];
}

interface State {
	roa104?: Roa104;
}

function roa104Of(state: State): Roa104 {
	state.roa104 ??= {};
	return state.roa104;
}

function setupOf(state: State): NodeSetup {
	const setup = roa104Of(state).setup;
	expect(setup, 'the node is set up').toBeDefined();
	return setup as NodeSetup;
}

function itemsOf(state: State): Json[] {
	const items = roa104Of(state).items;
	expect(items, 'the node has not run').toBeDefined();
	return items as Json[];
}

Given(
	/^a MET Norway Weather node with Resource "([^"]+)", Operation "([^"]+)"(?:, | and )(.+)$/,
	(state: State, resource: string, operation: string, settings: string) => {
		roa104Of(state).setup = { resource, operation, settings: settingsOf(settings) };
	},
);

Given('the node of scenario 1', (state: State) => {
	roa104Of(state).setup = { ...forecastNode, settings: [...forecastNode.settings] };
});

Given(/^Output "([^"]+)" with Fields (.+)$/, (state: State, output: string, fields: string) => {
	const roa104 = roa104Of(state);
	roa104.output = output;
	roa104.fields = namesOf(fields);
});

When(/^the node runs and MET answers with the recorded response (\S+)$/, async (state: State, recording: string) => {
	const roa104 = roa104Of(state);
	expect(roa104.output, 'Output is set').toBeDefined();
	roa104.recording = recording;
	roa104.items = await runNode(setupOf(state), roa104.output as string, roa104.fields, recording);
});

Then(/^the node outputs (\d+) items, one per time step in the file$/, (state: State, count: string) => {
	const recording = roa104Of(state).recording as string;
	const body = JSON.parse(readFileSync(repoFile(recording), 'utf8')) as { properties: { timeseries: unknown[] } };
	expect(body.properties.timeseries.length, `time steps in ${recording}`).toBe(Number(count));
	expect(itemsOf(state).length, 'items').toBe(Number(count));
});

Then(/^the node outputs the same number of items as with Output "([^"]+)"$/, async (state: State, output: string) => {
	const roa104 = roa104Of(state);
	const other = await runNode(setupOf(state), output, undefined, roa104.recording as string);
	expect(other.length, `items with Output ${output}`).toBeGreaterThan(0);
	expect(itemsOf(state).length, 'items').toBe(other.length);
});

Then(/^(the first|the last|every) item has exactly the keys (.+)$/, (state: State, which: string, keys: string) => {
	const names = namesOf(keys);
	for (const { json, label } of itemsNamed(itemsOf(state), which)) {
		expectKeys(json, names, label);
	}
});

Then(/^(the first|the last|every) item has units exactly (\{.*\})$/, (state: State, which: string, units: string) => {
	const expected = JSON.parse(units) as Json;
	for (const { json, label } of itemsNamed(itemsOf(state), which)) {
		expectUnits(json, expected, label);
	}
});

Then(/^no item has the key "([^"]+)"$/, (state: State, key: string) => {
	expectNoKey(itemsOf(state), key, `no item has ${key}`);
});
