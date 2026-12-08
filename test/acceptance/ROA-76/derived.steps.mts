// Step definitions for test/acceptance/ROA-76/derived.feature (R-OUT-03, R-OUT-06). See README.md
// in this directory. Every step of the feature is defined here, so a definition of the same text in
// a shared directory does not run for these scenarios. The node is run by harness.mts. Nothing here
// reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectDerived,
	expectItems,
	expectSourceKeys,
	namesOf,
	operationNamed,
	runSelected,
	type Json,
	type OperationName,
} from './harness.mts';

interface Roa76 {
	operation?: OperationName;
	fields?: string[];
	recorded?: boolean;
	items?: Json[];
}

interface State {
	roa76?: Roa76;
}

function roa76Of(state: State): Roa76 {
	state.roa76 ??= {};
	return state.roa76;
}

function itemsOf(state: State): Json[] {
	const items = roa76Of(state).items;
	expect(items, 'the node has not run').toBeDefined();
	return items as Json[];
}

// A list of bare names as the issue writes it: `a, b and c`.
function bareNamesOf(text: string): string[] {
	return text
		.trim()
		.split(/, | and /)
		.map((name) => name.trim());
}

Given(/^(Sun|Moon|Ocean) with Fields (.+)$/, (state: State, operation: string, fields: string) => {
	const roa76 = roa76Of(state);
	roa76.operation = operationNamed(operation);
	roa76.fields = namesOf(fields);
});

Given('MET answers with its recording', (state: State) => {
	roa76Of(state).recorded = true;
});

When('the node runs', async (state: State) => {
	const roa76 = roa76Of(state);
	expect(roa76.operation, 'the operation is set').toBeDefined();
	expect(roa76.recorded, 'MET answers with its recording').toBe(true);
	roa76.items = await runSelected(roa76.operation as OperationName, roa76.fields as string[]);
});

Then(
	/^the node outputs (\d+) items, each with exactly the keys (.+)$/,
	(state: State, count: string, keys: string) => {
		const roa76 = roa76Of(state);
		expectItems(
			itemsOf(state),
			{
				operation: roa76.operation as OperationName,
				fields: roa76.fields as string[],
				count: Number(count),
				keys: namesOf(keys),
			},
			String(roa76.operation),
		);
	},
);

Then(/^the source of every item holds exactly (.+)$/, (state: State, keys: string) => {
	expectSourceKeys(itemsOf(state), bareNamesOf(keys), String(roa76Of(state).operation));
});

Then(/^its derived is exactly \[(.+)\] and its derivedNote is the note$/, (state: State, derived: string) => {
	expectDerived(itemsOf(state), namesOf(derived), String(roa76Of(state).operation));
});
