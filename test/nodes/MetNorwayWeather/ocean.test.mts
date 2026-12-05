import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const oceanModule = '../../../nodes/MetNorwayWeather/ocean.ts';
const sourceModule = '../../../nodes/MetNorwayWeather/source.ts';

interface OceanModule {
	oceanCoverage: string;
	oceanProduct: string;
	isInlandAnswer: (body: unknown) => boolean;
	oceanInlandError: (node: unknown, itemIndex?: number) => Error & { failure?: unknown; description?: unknown };
	simplifyOcean: (
		body: unknown,
		requested: { latitude: number; longitude: number },
	) => Array<Record<string, unknown>>;
}

async function loadOcean(): Promise<OceanModule> {
	return (await import(oceanModule)) as OceanModule;
}

function fixture(name: string): Record<string, unknown> {
	const url = new URL(`../../fixtures/oceanforecast/${name}`, import.meta.url);
	return JSON.parse(readFileSync(url, 'utf8')) as Record<string, unknown>;
}

const node = { name: 'MET Norway Weather', type: 'n8n-nodes-metno.metNorwayWeather' };

describe('simplifyOcean', () => {
	it('gives one item per time step with the requested and the returned coordinates', async () => {
		const { simplifyOcean } = await loadOcean();
		const items = simplifyOcean(fixture('of-complete-sea.json'), { latitude: 60.4, longitude: 4.5 });
		expect(items).toHaveLength(195);
		expect(items[0]).toMatchObject({
			time: '2026-12-03T21:00:00Z',
			latitude: 60.393,
			longitude: 4.5142,
			requestedLatitude: 60.4,
			requestedLongitude: 4.5,
			snapped: true,
			sea_water_temperature: 9.4,
			sea_water_speed: 0.2,
		});
		expect(items[0]).not.toHaveProperty('altitude');
		expect((items[0] as { units: Record<string, string> }).units.sea_water_temperature).toBe('celsius');
	});

	it('marks a point that was not moved as not snapped', async () => {
		const { simplifyOcean } = await loadOcean();
		const body = fixture('of-complete-sea.json');
		(body.geometry as { coordinates: number[] }).coordinates = [4.5, 60.4];
		const items = simplifyOcean(body, { latitude: 60.4, longitude: 4.5 });
		expect(items.every((item) => item.snapped === false)).toBe(true);
	});

	it('gives no item for a time series that is empty', async () => {
		const { simplifyOcean } = await loadOcean();
		expect(simplifyOcean(fixture('of-complete-inland.json'), { latitude: 61.5, longitude: 9.5 })).toEqual([]);
	});
});

describe('isInlandAnswer', () => {
	it('is true for the answer MET gives for a point on land', async () => {
		const { isInlandAnswer } = await loadOcean();
		expect(isInlandAnswer(fixture('of-complete-inland.json'))).toBe(true);
	});

	it('is false for an answer with time steps', async () => {
		const { isInlandAnswer } = await loadOcean();
		expect(isInlandAnswer(fixture('of-complete-sea.json'))).toBe(false);
	});
});

describe('oceanInlandError', () => {
	it('is an input error with the cause configuration-invalid and advice to choose a point at sea', async () => {
		const { oceanInlandError } = await loadOcean();
		const error = oceanInlandError(node, 0);
		expect(error.message).toBe('There is no ocean forecast for this location');
		expect(error.failure).toEqual({ cause: 'configuration-invalid' });
		expect(String(error.description).toLowerCase()).toContain('sea');
		expect(String(error.description).toLowerCase()).toContain('coast');
	});
});

describe('the coverage of Ocean Forecast', () => {
	it('names the seas of Northern and Western Europe and the product', async () => {
		const { oceanCoverage, oceanProduct } = await loadOcean();
		expect(oceanCoverage).toBe('the seas of Northern and Western Europe');
		expect(oceanProduct).toBe('oceanforecast/2.0');
	});
});

describe('the derived note', () => {
	it('is the note that R-OUT-06 gives', async () => {
		const source = (await import(sourceModule)) as { derivedNote: string };
		expect(source.derivedNote).toBe(
			'Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway.',
		);
	});
});
