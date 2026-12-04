// Step definitions for test/acceptance/ROA-9/coordinates.feature (R-CO-01 to R-CO-03).
//
// The code under test is prepareCoordinates in nodes/MetNorwayWeather/coordinates.ts. It is
// imported when a scenario runs, not when this file loads, because every step file is loaded
// for every feature file.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { INode } from 'n8n-workflow';
import { NodeApiError, NodeError } from 'n8n-workflow';
import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';

// Used for the coordinate a scenario does not name. Both lie well inside their ranges.
const defaultLatitude = 59.9139;
const defaultLongitude = 10.7522;

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';

interface CoordinateState {
	roa9Latitude?: number | string;
	roa9Longitude?: number | string;
	roa9Node?: INode;
	roa9Prepared?: boolean;
	roa9Result?: { latitude: string; longitude: string };
	roa9Error?: unknown;
}

function makeNode(): INode {
	return {
		id: 'roa-9-node',
		name: 'MET Norway Weather',
		type: 'n8n-nodes-metno.metNorwayWeather',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};
}

function setCoordinates(
	state: CoordinateState,
	latitude: number | string,
	longitude: number | string,
): void {
	state.roa9Latitude = latitude;
	state.roa9Longitude = longitude;
}

Given(new RegExp(`^Latitude is ${number}$`), (state: CoordinateState, input: string) => {
	setCoordinates(state, Number(input), defaultLongitude);
});

Given(new RegExp(`^Longitude is ${number}$`), (state: CoordinateState, input: string) => {
	setCoordinates(state, defaultLatitude, Number(input));
});

Given(
	new RegExp(`^Latitude is the number ${number}$`),
	(state: CoordinateState, input: string) => {
		setCoordinates(state, Number(input), defaultLongitude);
	},
);

Given(
	new RegExp(`^Latitude is ${number} and Longitude is ${number}$`),
	(state: CoordinateState, latitude: string, longitude: string) => {
		setCoordinates(state, Number(latitude), Number(longitude));
	},
);

Given(
	new RegExp(`^Latitude is the text "([^"]*)" and Longitude is ${number}$`),
	(state: CoordinateState, text: string, longitude: string) => {
		setCoordinates(state, text, Number(longitude));
	},
);

When('the node prepares the coordinates for a request', async (state: CoordinateState) => {
	const { prepareCoordinates } = await import('../../../nodes/MetNorwayWeather/coordinates.ts');
	if (state.roa9Latitude === undefined || state.roa9Longitude === undefined) {
		throw new Error('The scenario gave no coordinates');
	}
	state.roa9Node = makeNode();
	state.roa9Prepared = true;
	state.roa9Result = undefined;
	state.roa9Error = undefined;
	try {
		state.roa9Result = prepareCoordinates(state.roa9Node, state.roa9Latitude, state.roa9Longitude);
	} catch (error) {
		state.roa9Error = error;
	}
});

function expectAccepted(state: CoordinateState): { latitude: string; longitude: string } {
	expect(state.roa9Prepared, 'the coordinates were not prepared').toBe(true);
	expect(state.roa9Error, 'the coordinates were refused').toBeUndefined();
	expect(state.roa9Result).toBeDefined();
	return state.roa9Result as { latitude: string; longitude: string };
}

function expectRefused(state: CoordinateState, parameter: string): void {
	expect(state.roa9Prepared, 'the coordinates were not prepared').toBe(true);
	expect(state.roa9Result, 'coordinate text was produced for a request').toBeUndefined();
	const error = state.roa9Error;
	expect(error, 'the coordinates were accepted').toBeDefined();
	// An input error is an n8n node error that does not report a response from MET.
	expect(error).toBeInstanceOf(NodeError);
	expect(error).not.toBeInstanceOf(NodeApiError);
	expect((error as Error).message).toContain(parameter);
}

Then(/^(Latitude|Longitude) is accepted$/, (state: CoordinateState) => {
	expectAccepted(state);
});

Then(/^the latitude sent is "([^"]*)"$/, (state: CoordinateState, sent: string) => {
	expect(expectAccepted(state).latitude).toBe(sent);
});

Then(/^the longitude sent is "([^"]*)"$/, (state: CoordinateState, sent: string) => {
	expect(expectAccepted(state).longitude).toBe(sent);
});

Then(
	/^the latitude sent is "([^"]*)" and the longitude sent is "([^"]*)"$/,
	(state: CoordinateState, latitude: string, longitude: string) => {
		const result = expectAccepted(state);
		expect(result.latitude).toBe(latitude);
		expect(result.longitude).toBe(longitude);
	},
);

Then(
	/^these match the query "([^"]*)" of (\S+)$/,
	(state: CoordinateState, query: string, metaPath: string) => {
		const result = expectAccepted(state);
		const metaFile = fileURLToPath(new URL(`../../../${metaPath}`, import.meta.url));
		const meta = JSON.parse(readFileSync(metaFile, 'utf8')) as { request: { path: string } };
		const recordedQuery = meta.request.path.slice(meta.request.path.indexOf('?') + 1);
		expect(recordedQuery).toBe(query);
		expect(`lat=${result.latitude}&lon=${result.longitude}`).toBe(recordedQuery);
	},
);

Then(
	/^the outcome is accepted, (latitude|longitude) sent "([^"]*)"$/,
	(state: CoordinateState, which: 'latitude' | 'longitude', sent: string) => {
		expect(expectAccepted(state)[which]).toBe(sent);
	},
);

Then(
	/^the outcome is refused with an input error whose message contains "([^"]*)"$/,
	(state: CoordinateState, parameter: string) => {
		expectRefused(state, parameter);
	},
);

Then(
	/^(?:Latitude|Longitude) is refused with an input error whose message contains "([^"]*)"$/,
	(state: CoordinateState, parameter: string) => {
		expectRefused(state, parameter);
	},
);

Then('no coordinate text is produced for a request', (state: CoordinateState) => {
	expect(state.roa9Prepared, 'the coordinates were not prepared').toBe(true);
	expect(state.roa9Result, 'coordinate text was produced for a request').toBeUndefined();
});
