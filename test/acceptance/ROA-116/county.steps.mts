// Step definitions for test/acceptance/ROA-116/county.feature. See README.md in this directory.
// The description is read from the trigger's node description only. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import { triggerParameterDescription } from './harness.mts';

interface Roa116 {
	trigger?: boolean;
	description?: unknown;
}

interface State {
	roa116?: Roa116;
}

function roa116Of(state: State): Roa116 {
	state.roa116 ??= {};
	return state.roa116;
}

Given(/^the MET Norway Weather Alert Trigger$/, (state: State) => {
	roa116Of(state).trigger = true;
});

When(/^the description of its County parameter is read$/, async (state: State) => {
	const roa116 = roa116Of(state);
	expect(roa116.trigger, 'the trigger of the scenario').toBe(true);
	roa116.description = await triggerParameterDescription('County');
});

Then(/^it is exactly "(.*)"$/, (state: State, text: string) => {
	expect(roa116Of(state).description, 'the County description of the trigger').toBe(text);
});
