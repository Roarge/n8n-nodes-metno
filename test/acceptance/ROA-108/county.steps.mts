// Step definitions for test/acceptance/ROA-108/county.feature. See README.md in this directory.
// The description is read from the node's description only. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import { parameterDescription } from '../ROA-71/harness.mts';

interface Roa108 {
	resource?: string;
	operation?: string;
	description?: unknown;
}

interface State {
	roa108?: Roa108;
}

function roa108Of(state: State): Roa108 {
	state.roa108 ??= {};
	return state.roa108;
}

Given(/^Weather Alert Get Many$/, (state: State) => {
	const roa108 = roa108Of(state);
	roa108.resource = 'Weather Alert';
	roa108.operation = 'Get Many';
});

When(/^the description of the County parameter is read$/, async (state: State) => {
	const roa108 = roa108Of(state);
	expect(roa108.resource, 'the resource of the scenario').toBeDefined();
	roa108.description = await parameterDescription(
		roa108.resource as string,
		roa108.operation as string,
		'County',
	);
});

Then(/^it is exactly "(.*)"$/, (state: State, text: string) => {
	expect(roa108Of(state).description, 'the County description').toBe(text);
});
