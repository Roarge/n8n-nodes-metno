// Criterion 4 of ROA-104: the scenarios of criteria 1 and 2 run through the node, with MET's answers
// served by the test, and give the outcome the issue asks for. Each test fails on the node before
// the change, whose Selected Fields items keep the whole units of their simplified item. See
// README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	airQualityNode,
	expectKeys,
	expectUnits,
	forecastNode,
	recordings,
	runNode,
	tideNode,
	type NodeSetup,
} from './harness.mts';

async function expectOneFieldWithUnits(setup: NodeSetup, field: string, unit: string, recording: string): Promise<void> {
	const simplified = await runNode(setup, 'Simplified', undefined, recording);
	expect(simplified.length, `${setup.resource} items with Output Simplified`).toBeGreaterThan(0);
	const items = await runNode(setup, 'Selected Fields', [field, 'units'], recording);
	expect(items.length, `${setup.resource} items`).toBe(simplified.length);
	items.forEach((json, index) => {
		const label = `${setup.resource} item ${index + 1}`;
		expectKeys(json, [field, 'units', 'source'], label);
		expectUnits(json, { [field]: unit }, label);
	});
}

describe('ROA-104 criterion 4', () => {
	it('a Forecast item with Fields naming units holds the units of its chosen fields only', async () => {
		const items = await runNode(
			forecastNode,
			'Selected Fields',
			['air_temperature', 'next_1_hours_precipitation_amount', 'next_1_hours_symbol_code', 'units'],
			recordings.forecast,
		);
		expect(items.length, 'Forecast items').toBe(83);
		const first = items[0] as Record<string, unknown>;
		const last = items[items.length - 1] as Record<string, unknown>;
		expectKeys(
			first,
			['air_temperature', 'next_1_hours_precipitation_amount', 'next_1_hours_symbol_code', 'units', 'source'],
			'the first item',
		);
		expectUnits(first, { air_temperature: 'celsius', next_1_hours_precipitation_amount: 'mm' }, 'the first item');
		expectKeys(last, ['air_temperature', 'units', 'source'], 'the last item');
		expectUnits(last, { air_temperature: 'celsius' }, 'the last item');
	});

	it('every Air Quality item with Fields AQI and units holds units with AQI alone', async () => {
		await expectOneFieldWithUnits(airQualityNode, 'AQI', '1', recordings.airQuality);
	});

	it('every Tide item with Fields total and units holds units with total alone', async () => {
		await expectOneFieldWithUnits(tideNode, 'total', 'm', recordings.tide);
	});
});
