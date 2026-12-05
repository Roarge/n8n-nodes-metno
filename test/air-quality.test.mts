import { describe, expect, it } from 'vitest';
import { NodeApiError, type INode } from 'n8n-workflow';

const airQualityModule = '../nodes/MetNorwayWeather/airQuality.ts';

interface AirQualityModule {
	simplifyAirQuality: (body: unknown) => Array<Record<string, unknown>>;
	airQualityAreaError: (
		node: INode,
		response: { statusCode: number; body: unknown },
		itemIndex?: number,
	) => NodeApiError | undefined;
}

async function loadModule(): Promise<AirQualityModule> {
	return (await import(airQualityModule)) as AirQualityModule;
}

const node: INode = {
	id: 'roa-30-unit-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

// A small answer with one hourly entry, one entry with a reason, and one entry without a reason.
function answer(): unknown {
	return {
		meta: {
			reftime: '2026-12-03T12:00:00Z',
			location: {
				name: 'Vaskerelven',
				areaclass: 'grunnkrets',
				longitude: '5.32210',
				latitude: '60.39130',
				path: 'Vestland/Bergen/Bergen Sentrum/Vaskerelven',
				areacode: '46010130',
			},
		},
		data: {
			time: [
				{
					from: '2026-12-03T18:00:00Z',
					to: '2026-12-03T18:00:00Z',
					variables: {
						AQI: { value: 1.5, units: '1' },
						no2_concentration: { value: 35, units: 'ug/m3' },
					},
					reason: { variables: [], sources: [] },
				},
				{
					from: '2026-12-03T19:00:00Z',
					to: '2026-12-03T19:00:00Z',
					variables: { AQI: { value: 1.6, units: '1' } },
					reason: { variables: ['pm10_concentration'], sources: ['traffic'] },
				},
				{
					from: '2026-12-03T23:00:00Z',
					to: '2026-12-04T22:00:00Z',
					variables: { AQI: { value: 1.7, units: '1' } },
				},
			],
		},
	};
}

describe('simplifyAirQuality', () => {
	it('gives one item per entry, with the period, the reference time and the location (R-AQ-03, R-AQ-04)', async () => {
		const { simplifyAirQuality } = await loadModule();
		const items = simplifyAirQuality(answer());
		expect(items.length).toBe(3);
		expect(items[0]).toStrictEqual({
			from: '2026-12-03T18:00:00Z',
			to: '2026-12-03T18:00:00Z',
			reftime: '2026-12-03T12:00:00Z',
			AQI: 1.5,
			no2_concentration: 35,
			units: { AQI: '1', no2_concentration: 'ug/m3' },
			reasonVariables: [],
			reasonSources: [],
			locationName: 'Vaskerelven',
			areaclass: 'grunnkrets',
			areacode: '46010130',
			path: 'Vestland/Bergen/Bergen Sentrum/Vaskerelven',
			latitude: 60.3913,
			longitude: 5.3221,
		});
	});

	it('copies the reason lists only when the entry has a reason (R-AQ-03)', async () => {
		const { simplifyAirQuality } = await loadModule();
		const items = simplifyAirQuality(answer());
		expect(items[1]).toMatchObject({
			reasonVariables: ['pm10_concentration'],
			reasonSources: ['traffic'],
		});
		expect(items[2]).not.toHaveProperty('reasonVariables');
		expect(items[2]).not.toHaveProperty('reasonSources');
	});
});

describe('airQualityAreaError', () => {
	it('reports a 400 whose detail starts with unknown location as outside Norway (R-AQ-05)', async () => {
		const { airQualityAreaError } = await loadModule();
		const error = airQualityAreaError(node, {
			statusCode: 400,
			body: { detail: 'unknown location: (139.6503,35.6762)' },
		});
		expect(error).toBeInstanceOf(NodeApiError);
		expect(error?.message).toBe('The location is outside the area covered by Air Quality');
		expect(error?.failure).toStrictEqual({ cause: 'configuration-invalid' });
		expect(error?.httpCode).toBe('400');
		expect(error?.description).toContain('Air Quality covers Norway.');
	});

	it('puts any other detail of a 400 into the description (R-AQ-05)', async () => {
		const { airQualityAreaError } = await loadModule();
		const error = airQualityAreaError(node, {
			statusCode: 400,
			body: { detail: 'station not found: ABC123' },
		});
		expect(error?.description).toBe('station not found: ABC123');
		expect(error?.message).toBe('MET Norway did not accept the request parameters');
	});

	it('leaves other statuses and bodies without a detail to the general errors', async () => {
		const { airQualityAreaError } = await loadModule();
		expect(airQualityAreaError(node, { statusCode: 404, body: { detail: 'x' } })).toBeUndefined();
		expect(airQualityAreaError(node, { statusCode: 400, body: '400 Bad Request' })).toBeUndefined();
	});
});
