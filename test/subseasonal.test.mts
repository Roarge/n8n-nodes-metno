import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const subseasonalModule = '../nodes/MetNorwayWeather/subseasonal.ts';

interface SubseasonalModule {
	subseasonalCoverage: string;
	subseasonalProduct: string;
	simplifySubseasonal: (body: unknown) => Array<Record<string, unknown>>;
}

async function loadModule(): Promise<SubseasonalModule> {
	return (await import(subseasonalModule)) as SubseasonalModule;
}

function readBergen(): unknown {
	const path = new URL('./fixtures/subseasonal/ss-complete-bergen.json', import.meta.url);
	return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

// A Subseasonal answer with the given time steps and the units of the meta block.
function subseasonal(timeseries: unknown[]): unknown {
	return {
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [5.3221, 60.3913, 12] },
		properties: {
			meta: {
				updated_at: '2026-12-03T20:30:42Z',
				units: { air_temperature_max: 'celsius', precipitation_amount: 'mm' },
			},
			timeseries,
		},
	};
}

describe('Subseasonal Forecast', () => {
	it('names the coverage that the 422 description gives and the product for source', async () => {
		const module = await loadModule();
		expect(module.subseasonalCoverage).toBe('Norway, Sweden, Finland and Denmark');
		expect(module.subseasonalProduct).toBe('subseasonal/1.0');
	});

	it('gives one item per time step, with 24-hour values and 7-day values named as Forecast names them', async () => {
		const { simplifySubseasonal } = await loadModule();
		const items = simplifySubseasonal(
			subseasonal([
				{
					time: '2026-12-04T00:00:00Z',
					data: {
						next_24_hours: { details: { air_temperature_max: 8.2, precipitation_amount: 0 } },
						next_7_days: { details: { precipitation_amount: 39.2 } },
					},
				},
			]),
		);
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			time: '2026-12-04T00:00:00Z',
			next_24_hours_air_temperature_max: 8.2,
			next_24_hours_precipitation_amount: 0,
			next_7_days_precipitation_amount: 39.2,
			units: {
				next_24_hours_air_temperature_max: 'celsius',
				next_24_hours_precipitation_amount: 'mm',
				next_7_days_precipitation_amount: 'mm',
			},
		});
	});

	it('gives a step without 7-day values no field whose name starts with next_7_days_', async () => {
		const { simplifySubseasonal } = await loadModule();
		const items = simplifySubseasonal(
			subseasonal([
				{
					time: '2026-12-24T00:00:00Z',
					data: { next_24_hours: { details: { precipitation_amount: 2.2 } } },
				},
			]),
		);
		const keys = Object.keys(items[0] ?? {});
		expect(keys.filter((key) => key.startsWith('next_7_days_'))).toEqual([]);
		expect(Object.keys(items[0]?.units as object).filter((key) => key.startsWith('next_7_days_'))).toEqual([]);
	});

	it('gives 26 items from the recorded Bergen answer, 20 of them with 7-day values', async () => {
		const { simplifySubseasonal } = await loadModule();
		const items = simplifySubseasonal(readBergen());
		expect(items).toHaveLength(26);
		expect(items.filter((item) => 'next_7_days_precipitation_amount' in item)).toHaveLength(20);
		expect(items[25]).toMatchObject({
			time: '2026-12-29T00:00:00Z',
			next_24_hours_air_temperature_mean_percentile_10: -1.3,
		});
	});
});
