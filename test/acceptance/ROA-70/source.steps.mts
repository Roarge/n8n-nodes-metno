// Step definitions for test/acceptance/ROA-70/source.feature (R-OUT-04, R-OUT-05, R-OUT-06). See
// README.md in this directory. Every step of the feature is defined here, so a definition of the
// same text in a shared directory does not run for these scenarios. The node is run by
// harness.mts. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	clockTime,
	expectInstant,
	headerlessAnswer,
	outputItems,
	recordedAnswer,
	runNode,
	simplifiedSourceKeys,
	sourceKeys,
	sourceOf,
	type Answer,
	type Item,
	type Output,
	type Resource,
	type RunResult,
} from './harness.mts';

interface Roa70 {
	resource?: Resource;
	output?: Output;
	clock: boolean;
	answer?: Answer;
	result?: RunResult;
}

interface State {
	roa70?: Roa70;
}

function roa70Of(state: State): Roa70 {
	state.roa70 ??= { clock: false };
	return state.roa70;
}

function resourceOf(state: State): Resource {
	const resource = roa70Of(state).resource;
	expect(resource, 'no operation is set').toBeDefined();
	return resource as Resource;
}

// The output items of the run, with their sources.
function sources(state: State): Array<Record<string, unknown>> {
	const roa70 = roa70Of(state);
	expect(roa70.result, 'the node has not run').toBeDefined();
	const items: Item[] = outputItems(roa70.result as RunResult, resourceOf(state), roa70.output as Output);
	return items.map((item, index) => sourceOf(item, index));
}

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

// Setup

Given(/^(Sun|Moon) with Output (Simplified|Raw)$/, (state: State, resource: string, output: string) => {
	const roa70 = roa70Of(state);
	roa70.resource = resource as Resource;
	roa70.output = output as Output;
});

Given('the clock reads 2026-12-03T21:21:00Z when the response is received', (state: State) => {
	expect(clockTime).toBe('2026-12-03T21:21:00Z');
	roa70Of(state).clock = true;
});

Given('MET answers with its recording', (state: State) => {
	roa70Of(state).answer = recordedAnswer(resourceOf(state));
});

Given('MET answers with the response described above', (state: State) => {
	roa70Of(state).answer = headerlessAnswer(resourceOf(state));
});

// Running

When('the node runs', async (state: State) => {
	const roa70 = roa70Of(state);
	expect(roa70.answer, 'no answer from MET is set').toBeDefined();
	expect(roa70.output, 'no output is set').toBeDefined();
	roa70.result = await runNode({
		resource: resourceOf(state),
		output: roa70.output as Output,
		answer: roa70.answer as Answer,
		clock: roa70.clock,
	});
});

// Outcome

Then('every output item has source.fetchedAt denoting 2026-12-03T21:21:00Z', (state: State) => {
	sources(state).forEach((source, index) => {
		expectInstant(source.fetchedAt, '2026-12-03T21:21:00Z', `source.fetchedAt of item ${index + 1}`);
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
	'the source of every output item holds exactly fetchedAt, revalidatedAt, expires, lastModified, fromStore, product, attribution, licenceUrl, derived and derivedNote',
	(state: State) => {
		expect(roa70Of(state).output, 'this step reads Simplified output').toBe('Simplified');
		sources(state).forEach((source, index) => {
			expect(Object.keys(source).sort(), `keys of the source of item ${index + 1}`).toStrictEqual(
				[...simplifiedSourceKeys].sort(),
			);
		});
	},
);

Then(
	'the source of the output item holds exactly fetchedAt, revalidatedAt, expires, lastModified, fromStore, product, attribution and licenceUrl',
	(state: State) => {
		expect(roa70Of(state).output, 'this step reads Raw output').toBe('Raw');
		sources(state).forEach((source, index) => {
			expect(Object.keys(source).sort(), `keys of the source of item ${index + 1}`).toStrictEqual(
				[...sourceKeys].sort(),
			);
		});
	},
);

Then(
	/^its attribution is "([^"]*)" and its licenceUrl is "([^"]*)"$/,
	(state: State, attribution: string, licenceUrl: string) => {
		sources(state).forEach((source, index) => {
			expect(source.attribution, `source.attribution of item ${index + 1}`).toBe(attribution);
			expect(source.licenceUrl, `source.licenceUrl of item ${index + 1}`).toBe(licenceUrl);
		});
	},
);

Then(/^its derived is exactly (\[.*\])$/, (state: State, list: string) => {
	const expected = JSON.parse(list) as unknown;
	sources(state).forEach((source, index) => {
		expect(source.derived, `source.derived of item ${index + 1}`).toStrictEqual(expected);
	});
});

Then(/^its derivedNote is "([^"]*)"$/, (state: State, note: string) => {
	sources(state).forEach((source, index) => {
		expect(source.derivedNote, `source.derivedNote of item ${index + 1}`).toBe(note);
	});
});

Then('it holds neither derived nor derivedNote', (state: State) => {
	sources(state).forEach((source, index) => {
		expect(has(source, 'derived'), `source of item ${index + 1} has derived`).toBe(false);
		expect(has(source, 'derivedNote'), `source of item ${index + 1} has derivedNote`).toBe(false);
	});
});
