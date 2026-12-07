// Unit tests for the Weather Alert Get Many output and query (R-AL-01, R-AL-04, R-AL-06,
// R-OUT-11). The answers are the recorded responses in test/fixtures/metalerts/.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NodeOperationError, type INode } from 'n8n-workflow';
import { alertQuery, countyText, pointText, simplifyAlerts } from '../nodes/MetNorwayWeather/alerts.ts';

const node = {
	id: 'unit-test-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
} as INode;

function recorded(name: string): unknown {
	const path = fileURLToPath(new URL(`../test/fixtures/metalerts/${name}`, import.meta.url));
	return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

describe('alertQuery', () => {
	it('gives only the language when no filter is set', () => {
		expect(alertQuery([['lang', 'en']])).toBe('lang=en');
	});

	it('encodes the values and keeps the order it is given', () => {
		expect(
			alertQuery([
				['lang', 'no'],
				['incidentName', 'storm 1'],
				['lat', '60.3913'],
			]),
		).toBe('lang=no&incidentName=storm%201&lat=60.3913');
	});
});

describe('simplifyAlerts', () => {
	it('gives one item per feature in MET order, without resources or altitude fields', () => {
		const body = recorded('ma-current-en-marine.json');
		const items = simplifyAlerts(body, false);
		expect(items).toHaveLength(29);
		const first = items[0] as Record<string, unknown>;
		expect(first.id).toBe('2.49.0.1.578.0.20261203191020.068');
		expect(first.lang).toBe('en');
		expect(first.intervalStart).toBe('2026-12-02T17:00:00+00:00');
		expect(first.intervalEnd).toBe('2026-12-04T18:00:00+00:00');
		expect(first.capUrl).toBe(
			'https://api.met.no/weatherapi/metalerts/2.0/current?cap=2.49.0.1.578.0.20261203191020.068',
		);
		expect(first.county).toStrictEqual([]);
		expect(first.type).toBe('Update');
		for (const item of items) {
			expect(item).not.toHaveProperty('resources');
			expect(item).not.toHaveProperty('altitude_above_sea_level');
			expect(item).not.toHaveProperty('ceiling_above_sea_level');
			expect(item).not.toHaveProperty('geometry');
		}
	});

	it('adds the geometry of each feature only when asked', () => {
		const body = recorded('ma-current-nofilter.json') as { features: Array<{ geometry: unknown }> };
		const items = simplifyAlerts(body, true);
		expect(items).toHaveLength(31);
		items.forEach((item, index) => {
			expect(item.geometry).toStrictEqual(body.features[index]?.geometry);
		});
	});

	it('leaves capUrl out when a feature has no application/xml resource', () => {
		const body = {
			lang: 'en',
			features: [
				{
					type: 'Feature',
					geometry: null,
					when: { interval: ['a', 'b'] },
					properties: {
						id: 'x',
						resources: [{ mimeType: 'image/png', uri: 'https://example.invalid/map.png' }],
					},
				},
			],
		};
		const [item] = simplifyAlerts(body, false) as Array<Record<string, unknown>>;
		expect(item).not.toHaveProperty('capUrl');
		expect(item?.id).toBe('x');
	});

	it('gives no items for an answer with no features', () => {
		expect(simplifyAlerts(recorded('ma-current-county99.json'), false)).toStrictEqual([]);
	});

	it('refuses an answer that has no list of features', () => {
		expect(() => simplifyAlerts({ lang: 'en' }, false)).toThrow(/no list of alerts/);
	});
});

describe('countyText', () => {
	it('pads one digit to two', () => {
		expect(countyText(node, '3')).toBe('03');
		expect(countyText(node, '9')).toBe('09');
	});

	it('sends two digits unchanged and trims surrounding spaces', () => {
		expect(countyText(node, '03')).toBe('03');
		expect(countyText(node, ' 46 ')).toBe('46');
	});

	it('gives nothing for an empty County, which is not sent', () => {
		expect(countyText(node, '')).toBe('');
	});

	it.each(['123', '4a', '-3', '3.0', '03,46'])('refuses %s with an input error', (county) => {
		expect(() => countyText(node, county)).toThrow(NodeOperationError);
		expect(() => countyText(node, county)).toThrow(/County/);
	});
});

describe('pointText', () => {
	it('gives both coordinates when both are set, as they were typed', () => {
		expect(pointText(node, '60.3913', '5.3221')).toEqual({ latitude: '60.3913', longitude: '5.3221' });
	});

	it('gives nothing when neither is set', () => {
		expect(pointText(node, '', '')).toBeUndefined();
	});

	it.each([
		['60.3913', ''],
		['', '5.3221'],
	])('refuses latitude %s with longitude %s, saying both are needed', (latitude, longitude) => {
		expect(() => pointText(node, latitude, longitude)).toThrow(NodeOperationError);
		expect(() => pointText(node, latitude, longitude)).toThrow(/Latitude and Longitude must be given together/);
	});
});

describe('simplifyAlerts awareness fields (R-AL-05)', () => {
	it('splits awareness_level and awareness_type into five fields with numbers as numbers', () => {
		const items = simplifyAlerts(recorded('ma-current-nofilter.json'), false) as Array<
			Record<string, unknown>
		>;
		const orange = items.find((item) => item.id === '2.49.0.1.578.0.20261203085756.068');
		expect(orange).toBeDefined();
		expect(orange?.awarenessLevel).toBe(3);
		expect(orange?.awarenessColour).toBe('orange');
		expect(orange?.awarenessLevelName).toBe('Severe');
		expect(orange?.awarenessTypeId).toBe(10);
		expect(orange?.awarenessTypeName).toBe('rain');
		expect(orange?.awareness_level).toBe('3; orange; Severe');
		expect(orange?.awareness_type).toBe('10; rain');
	});

	it('keeps hyphens and capitals in type names as MET sent them', () => {
		const items = simplifyAlerts(recorded('ma-example-en.json'), false) as Array<
			Record<string, unknown>
		>;
		expect(items.map((item) => item.awarenessTypeName)).toStrictEqual([
			'forest-fire',
			'snow-ice',
			'rain-flood',
			'Thunderstorm',
			'rain-flood',
		]);
	});

	it('gives all five fields to every feature of a feed, and they rebuild the MET strings', () => {
		const body = recorded('ma-current-nofilter-ims.json') as { features: Array<Record<string, any>> };
		const items = simplifyAlerts(body, false) as Array<Record<string, any>>;
		expect(items).toHaveLength(body.features.length);
		items.forEach((item, index) => {
			const feature = body.features[index]?.properties;
			expect(item.awarenessLevel).not.toBeNull();
			expect(item.awarenessColour).not.toBeNull();
			expect(item.awarenessLevelName).not.toBeNull();
			expect(item.awarenessTypeId).not.toBeNull();
			expect(item.awarenessTypeName).not.toBeNull();
			expect(
				[String(item.awarenessLevel), item.awarenessColour, item.awarenessLevelName].join('; '),
			).toBe(feature.awareness_level);
			expect([String(item.awarenessTypeId), item.awarenessTypeName].join('; ')).toBe(
				feature.awareness_type,
			);
		});
	});
});
