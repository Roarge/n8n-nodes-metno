import { describe, expect, it } from 'vitest';

const simplifyModule = '../nodes/MetNorwayWeather/simplify.ts';

async function loadSimplifyForecast(): Promise<(body: unknown) => Array<Record<string, unknown>>> {
	const module = (await import(simplifyModule)) as {
		simplifyForecast: (body: unknown) => Array<Record<string, unknown>>;
	};
	return module.simplifyForecast;
}

// A Locationforecast answer with the given meta units, coordinates and time steps.
function forecast(options: {
	coordinates?: number[];
	units?: Record<string, string>;
	timeseries: unknown[];
}): unknown {
	return {
		type: 'Feature',
		geometry: { type: 'Point', coordinates: options.coordinates ?? [10.7522, 59.9139, 10] },
		properties: {
			meta: { updated_at: '2026-12-03T20:29:35Z', units: options.units ?? {} },
			timeseries: options.timeseries,
		},
	};
}

describe('simplifyForecast', () => {
	it('drops data, instant, details and summary from the names and joins the rest with _', async () => {
		const simplifyForecast = await loadSimplifyForecast();
		const [item] = simplifyForecast(
			forecast({
				timeseries: [
					{
						time: '2026-12-04T15:00:00Z',
						data: {
							instant: { details: { air_temperature: -0.5 } },
							next_6_hours: {
								summary: { symbol_code: 'fair_day' },
								details: { precipitation_amount: 1.2 },
							},
						},
					},
				],
			}),
		);
		expect(item).toStrictEqual({
			time: '2026-12-04T15:00:00Z',
			latitude: 59.9139,
			longitude: 10.7522,
			altitude: 10,
			updated_at: '2026-12-03T20:29:35Z',
			air_temperature: -0.5,
			next_6_hours_symbol_code: 'fair_day',
			next_6_hours_precipitation_amount: 1.2,
			units: {},
		});
	});

	it('keeps arrays unchanged and does not split them', async () => {
		const simplifyForecast = await loadSimplifyForecast();
		const [item] = simplifyForecast(
			forecast({
				timeseries: [{ time: '2026-12-04T15:00:00Z', data: { instant: { details: { levels: [1, 2, 3] } } } }],
			}),
		);
		expect(item?.levels).toStrictEqual([1, 2, 3]);
		expect(Object.keys(item ?? {})).not.toContain('levels_0');
	});

	it('gives a unit by the last path segment, and none for a value without one', async () => {
		const simplifyForecast = await loadSimplifyForecast();
		const [item] = simplifyForecast(
			forecast({
				units: { precipitation_amount: 'mm', air_temperature: 'celsius' },
				timeseries: [
					{
						time: '2026-12-04T15:00:00Z',
						data: {
							instant: { details: { air_temperature: 3 } },
							next_1_hours: {
								summary: { symbol_code: 'cloudy' },
								details: { precipitation_amount: 0 },
							},
						},
					},
				],
			}),
		);
		expect(item?.units).toStrictEqual({
			air_temperature: 'celsius',
			next_1_hours_precipitation_amount: 'mm',
		});
	});

	it('does not read a unit from inherited object names', async () => {
		const simplifyForecast = await loadSimplifyForecast();
		const [item] = simplifyForecast(
			forecast({
				timeseries: [{ time: '2026-12-04T15:00:00Z', data: { instant: { details: { constructor: 4 } } } }],
			}),
		);
		expect(item?.constructor).toBe(4);
		expect(item?.units).toStrictEqual({});
	});

	it('gives no altitude when the geometry has two coordinates', async () => {
		const simplifyForecast = await loadSimplifyForecast();
		const [item] = simplifyForecast(
			forecast({
				coordinates: [4.5142, 60.393],
				timeseries: [{ time: '2026-12-04T15:00:00Z', data: {} }],
			}),
		);
		expect(Object.keys(item ?? {})).not.toContain('altitude');
		expect(item?.latitude).toBe(60.393);
	});

	it('gives one item per time step in MET order, and none for an empty time series', async () => {
		const simplifyForecast = await loadSimplifyForecast();
		const items = simplifyForecast(
			forecast({
				timeseries: [
					{ time: '2026-12-04T15:00:00Z', data: {} },
					{ time: '2026-12-04T16:00:00Z', data: {} },
				],
			}),
		);
		expect(items.map((item) => item.time)).toStrictEqual(['2026-12-04T15:00:00Z', '2026-12-04T16:00:00Z']);
		expect(simplifyForecast(forecast({ timeseries: [] }))).toStrictEqual([]);
	});
});
