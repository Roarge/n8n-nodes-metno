// Step definitions for test/acceptance/ROA-69/source.feature (R-OUT-04, R-OUT-05). See README.md
// in this directory. Every step of the feature is defined here, so a definition of the same text
// in a shared directory does not run for these scenarios. The node is run by harness.mts.
// Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectInstant,
	headerlessAnswer,
	outputItems,
	recordedAnswer,
	runNode,
	sourceOf,
	type Answer,
	type Item,
	type Output,
	type Resource,
	type RunResult,
} from './harness.mts';

interface Roa69 {
	resource?: Resource;
	output?: Output;
	clock: boolean;
	answer?: Answer;
	result?: RunResult;
}

interface State {
	roa69?: Roa69;
}

function roa69Of(state: State): Roa69 {
	state.roa69 ??= { clock: false };
	return state.roa69;
}

function resourceOf(state: State): Resource {
	const resource = roa69Of(state).resource;
	expect(resource, 'no resource is set').toBeDefined();
	return resource as Resource;
}

// The output items of the run, with their sources.
function sources(state: State): Array<Record<string, unknown>> {
	const roa69 = roa69Of(state);
	expect(roa69.result, 'the node has not run').toBeDefined();
	const items: Item[] = outputItems(roa69.result as RunResult, resourceOf(state), roa69.output as Output);
	return items.map((item, index) => sourceOf(item, index));
}

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

// Setup

Given(/^(Weather Alert|Nowcast) with Output (Simplified|Raw)$/, (state: State, resource: string, output: string) => {
	const roa69 = roa69Of(state);
	roa69.resource = resource as Resource;
	roa69.output = output as Output;
});

Given('the clock reads 2026-12-03T21:20:00Z when the response is received', (state: State) => {
	roa69Of(state).clock = true;
});

Given('MET answers with its recording', (state: State) => {
	roa69Of(state).answer = recordedAnswer(resourceOf(state));
});

Given('MET answers with the response described above', (state: State) => {
	roa69Of(state).answer = headerlessAnswer(resourceOf(state));
});

// Running

When('the node runs', async (state: State) => {
	const roa69 = roa69Of(state);
	expect(roa69.answer, 'no answer from MET is set').toBeDefined();
	expect(roa69.output, 'no output is set').toBeDefined();
	roa69.result = await runNode({
		resource: resourceOf(state),
		output: roa69.output as Output,
		answer: roa69.answer as Answer,
		clock: roa69.clock,
	});
});

// Outcome

Then('every output item has source.fetchedAt denoting 2026-12-03T21:20:00Z', (state: State) => {
	sources(state).forEach((source, index) => {
		expectInstant(source.fetchedAt, '2026-12-03T21:20:00Z', `source.fetchedAt of item ${index + 1}`);
	});
});

Then(/^every output item has source\.expires "([^"]*)"$/, (state: State, expires: string) => {
	sources(state).forEach((source, index) => {
		expect(source.expires, `source.expires of item ${index + 1}`).toBe(expires);
	});
});

Then(/^every output item has source\.lastModified "([^"]*)"$/, (state: State, lastModified: string) => {
	sources(state).forEach((source, index) => {
		expect(source.lastModified, `source.lastModified of item ${index + 1}`).toBe(lastModified);
	});
});

Then('every output item has source.expires null and source.lastModified null', (state: State) => {
	sources(state).forEach((source, index) => {
		expect(has(source, 'expires'), `item ${index + 1} has source.expires`).toBe(true);
		expect(source.expires, `source.expires of item ${index + 1}`).toBeNull();
		expect(has(source, 'lastModified'), `item ${index + 1} has source.lastModified`).toBe(true);
		expect(source.lastModified, `source.lastModified of item ${index + 1}`).toBeNull();
	});
});

Then('every output item has source.revalidatedAt present and null', (state: State) => {
	sources(state).forEach((source, index) => {
		expect(has(source, 'revalidatedAt'), `item ${index + 1} has source.revalidatedAt`).toBe(true);
		expect(source.revalidatedAt, `source.revalidatedAt of item ${index + 1}`).toBeNull();
	});
});

Then('every output item has source.fromStore false, as a boolean', (state: State) => {
	sources(state).forEach((source, index) => {
		expect(source.fromStore, `source.fromStore of item ${index + 1}`).toBe(false);
	});
});

Then(/^every output item has source\.product "([^"]*)"$/, (state: State, product: string) => {
	sources(state).forEach((source, index) => {
		expect(source.product, `source.product of item ${index + 1}`).toBe(product);
	});
});

Then(
	'the source of every output item holds exactly fetchedAt, revalidatedAt, expires, lastModified, fromStore, product, attribution and licenceUrl',
	(state: State) => {
		const expected = [
			'fetchedAt',
			'revalidatedAt',
			'expires',
			'lastModified',
			'fromStore',
			'product',
			'attribution',
			'licenceUrl',
		].sort();
		sources(state).forEach((source, index) => {
			expect(Object.keys(source).sort(), `keys of the source of item ${index + 1}`).toStrictEqual(expected);
		});
	},
);

Then(/^its attribution is "([^"]*)"$/, (state: State, attribution: string) => {
	sources(state).forEach((source, index) => {
		expect(source.attribution, `source.attribution of item ${index + 1}`).toBe(attribution);
	});
});

Then(/^its licenceUrl is "([^"]*)"$/, (state: State, licenceUrl: string) => {
	sources(state).forEach((source, index) => {
		expect(source.licenceUrl, `source.licenceUrl of item ${index + 1}`).toBe(licenceUrl);
	});
});
