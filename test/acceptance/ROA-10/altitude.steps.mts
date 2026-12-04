// Step definitions for test/acceptance/ROA-10/altitude.feature (R-CO-04).
//
// The code under test is prepareAltitude in nodes/MetNorwayWeather/altitude.ts. It is imported
// when a scenario runs, not when this file loads, because every step file is loaded for every
// feature file.

import type { INode } from 'n8n-workflow';
import { NodeApiError, NodeError } from 'n8n-workflow';
import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';

type PrepareAltitude = (node: INode, altitude: number | string | undefined) => string | undefined;

interface AltitudeState {
	roa10Given?: boolean;
	roa10Altitude?: number | string;
	roa10Prepared?: boolean;
	roa10Returned?: boolean;
	roa10Result?: string;
	roa10Error?: unknown;
}

function makeNode(): INode {
	return {
		id: 'roa-10-node',
		name: 'MET Norway Weather',
		type: 'n8n-nodes-metno.metNorwayWeather',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};
}

Given(/^Altitude is (-?[0-9]+(?:\.[0-9]+)?)$/, (state: AltitudeState, input: string) => {
	state.roa10Given = true;
	state.roa10Altitude = Number(input);
});

Given(/^Altitude is the text "([^"]*)"$/, (state: AltitudeState, text: string) => {
	state.roa10Given = true;
	state.roa10Altitude = text;
});

Given('Altitude is not set', (state: AltitudeState) => {
	state.roa10Given = true;
	state.roa10Altitude = undefined;
});

When('the node prepares the altitude for a request', async (state: AltitudeState) => {
	const module = (await import('../../../nodes/MetNorwayWeather/altitude.ts')) as {
		prepareAltitude: PrepareAltitude;
	};
	if (state.roa10Given !== true) throw new Error('The scenario gave no Altitude');
	state.roa10Prepared = true;
	state.roa10Returned = false;
	state.roa10Result = undefined;
	state.roa10Error = undefined;
	try {
		state.roa10Result = module.prepareAltitude(makeNode(), state.roa10Altitude);
		state.roa10Returned = true;
	} catch (error) {
		state.roa10Error = error;
	}
});

function expectNotRefused(state: AltitudeState): void {
	expect(state.roa10Prepared, 'the altitude was not prepared').toBe(true);
	expect(state.roa10Error, 'the altitude was refused').toBeUndefined();
	expect(state.roa10Returned, 'prepareAltitude did not return').toBe(true);
}

Then('Altitude is accepted', (state: AltitudeState) => {
	expectNotRefused(state);
	expect(typeof state.roa10Result, 'no altitude text was produced').toBe('string');
});

Then(/^the altitude sent is "([^"]*)"$/, (state: AltitudeState, sent: string) => {
	expectNotRefused(state);
	expect(state.roa10Result).toBe(sent);
});

Then('Altitude is refused with an input error', (state: AltitudeState) => {
	expect(state.roa10Prepared, 'the altitude was not prepared').toBe(true);
	expect(state.roa10Returned, 'the altitude was accepted').toBe(false);
	const error = state.roa10Error;
	expect(error, 'the altitude was accepted').toBeDefined();
	// An input error is an n8n node error that does not report a response from MET.
	expect(error).toBeInstanceOf(NodeError);
	expect(error).not.toBeInstanceOf(NodeApiError);
});

Then('no altitude text is produced for a request', (state: AltitudeState) => {
	expect(state.roa10Prepared, 'the altitude was not prepared').toBe(true);
	expect(state.roa10Returned, 'prepareAltitude returned a value').toBe(false);
	expect(state.roa10Result, 'altitude text was produced for a request').toBeUndefined();
});

Then('nothing is refused', (state: AltitudeState) => {
	expectNotRefused(state);
});

Then('no altitude is produced for the request', (state: AltitudeState) => {
	expectNotRefused(state);
	expect(state.roa10Result).toBeUndefined();
});
