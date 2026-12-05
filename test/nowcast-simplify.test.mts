import { describe, expect, it } from 'vitest';

const nowcastModule = '../nodes/MetNorwayWeather/nowcast.ts';

async function loadSimplifyNowcast(): Promise<(body: unknown) => Array<Record<string, unknown>>> {
	const module = (await import(nowcastModule)) as {
		simplifyNowcast: (body: unknown) => Array<Record<string, unknown>>;
	};
	return module.simplifyNowcast;
}

// A Nowcast answer with the given radar coverage, or none, and the given time steps.
function nowcast(options: { radarCoverage?: string; timeseries: unknown[] }): unknown {
	const meta: Record<string, unknown> = {
		updated_at: '2026-12-03T21:12:04Z',
		units: { air_temperature: 'celsius', precipitation_rate: 'mm/h' },
	};
	if (options.radarCoverage !== undefined) {
		meta.radar_coverage = options.radarCoverage;
	}
	return {
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [5.3221, 60.3913, 4] },
		properties: { meta, timeseries: options.timeseries },
	};
}

describe('simplifyNowcast', () => {
	it('gives each time step its values, units and the radar coverage of the answer', async () => {
		const simplifyNowcast = await loadSimplifyNowcast();
		const items = simplifyNowcast(
			nowcast({
				radarCoverage: 'ok',
				timeseries: [
					{
						time: '2026-12-03T21:15:00Z',
						data: { instant: { details: { air_temperature: 8.4, precipitation_rate: 0 } } },
					},
					{ time: '2026-12-03T21:20:00Z', data: { instant: { details: { precipitation_rate: 0.2 } } } },
				],
			}),
		);
		expect(items).toHaveLength(2);
		expect(items[0]).toMatchObject({
			time: '2026-12-03T21:15:00Z',
			air_temperature: 8.4,
			precipitation_rate: 0,
			radar_coverage: 'ok',
			units: { air_temperature: 'celsius', precipitation_rate: 'mm/h' },
		});
		expect(items[1]).toMatchObject({
			time: '2026-12-03T21:20:00Z',
			precipitation_rate: 0.2,
			radar_coverage: 'ok',
			units: { precipitation_rate: 'mm/h' },
		});
		expect(items[1]).not.toHaveProperty('air_temperature');
	});

	it('keeps a step with no values as an item holding only the time and the coverage', async () => {
		const simplifyNowcast = await loadSimplifyNowcast();
		const [item] = simplifyNowcast(
			nowcast({
				radarCoverage: 'temporarily unavailable',
				timeseries: [{ time: '2026-12-03T21:20:00Z', data: { instant: { details: {} } } }],
			}),
		);
		expect(item?.radar_coverage).toBe('temporarily unavailable');
		expect(item?.units).toStrictEqual({});
		expect(item).not.toHaveProperty('precipitation_rate');
	});

	it('never puts radar_coverage in units', async () => {
		const simplifyNowcast = await loadSimplifyNowcast();
		const items = simplifyNowcast(
			nowcast({
				radarCoverage: 'no coverage',
				timeseries: [{ time: '2026-12-03T21:20:00Z', data: { instant: { details: {} } } }],
			}),
		);
		for (const item of items) {
			expect(item.units).not.toHaveProperty('radar_coverage');
		}
	});

	it('gives null for the coverage when the answer does not send one', async () => {
		const simplifyNowcast = await loadSimplifyNowcast();
		const [item] = simplifyNowcast(
			nowcast({ timeseries: [{ time: '2026-12-03T21:20:00Z', data: { instant: { details: {} } } }] }),
		);
		expect(item).toHaveProperty('radar_coverage', null);
	});
});
