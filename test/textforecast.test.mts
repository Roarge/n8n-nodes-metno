// Unit tests for the Text Forecast request path and simplified items (R-TX-01, R-TX-02, R-OUT-11).
// The recorded responses are read from test/fixtures/textforecast/.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { simplifyTextForecast, textForecastFile } from '../nodes/MetNorwayWeather/textForecast.ts';

function recorded(name: string): Record<string, unknown> {
	const path = fileURLToPath(new URL(`./fixtures/textforecast/${name}`, import.meta.url));
	return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
}

describe('textForecastFile (R-TX-01)', () => {
	it.each([
		['landOverview', 'en', 'landoverview'],
		['coast', 'en', 'coast_en'],
		['coast', 'no', 'coast_no'],
		['sea', 'en', 'sea_en'],
		['sea', 'no', 'sea_no'],
		['seaWmo', 'en', 'sea_wmo'],
		['severeWeatherOutlook', 'en', 'severe-weather-outlook'],
	])('forecast type %s with language %s is the file %s', (type, language, file) => {
		expect(textForecastFile(type, language)).toBe(file);
	});

	it('ignores the language for the types that have none', () => {
		expect(textForecastFile('landOverview', 'no')).toBe('landoverview');
		expect(textForecastFile('seaWmo', 'no')).toBe('sea_wmo');
	});

	it('refuses an unknown forecast type', () => {
		expect(() => textForecastFile('tide', 'en')).toThrow();
	});
});

describe('simplifyTextForecast (R-TX-02)', () => {
	it('gives one item per feature, in MET order, with the properties as sent', () => {
		const body = recorded('tf-sea-en.json');
		const features = body.features as Array<{ properties: Record<string, unknown> }>;
		const items = simplifyTextForecast(body, false);
		expect(items.length).toBe(56);
		items.forEach((item, index) => {
			for (const [name, value] of Object.entries(features[index]!.properties)) {
				expect(item[name]).toStrictEqual(value);
			}
		});
	});

	it('copies the interval and the collection fields, and leaves out type and features', () => {
		const body = recorded('tf-sea-en.json');
		const [first] = simplifyTextForecast(body, false);
		expect(first).toStrictEqual({
			lang: 'en',
			lastChange: '2026-12-03T21:40:16Z',
			synoptic: body.synoptic,
			area: 'Inner Skagerrak',
			title: 'Forecast for Inner Skagerrak from Thursday, 3 December 22:00 to Saturday, 5 December 10:00',
			text: 'West 6. Slight or moderate. Dry and good. ',
			wind_warning: '',
			ice_warning: '',
			polarlow_warning: '',
			intervalStart: '2026-12-03T22:00:00Z',
			intervalEnd: '2026-12-05T10:00:00Z',
		});
	});

	it('leaves out geometry unless it is asked for', () => {
		const items = simplifyTextForecast(recorded('tf-sea-en.json'), false);
		expect(items.every((item) => !('geometry' in item))).toBe(true);
	});

	it('adds each feature geometry, unchanged, when it is asked for', () => {
		const body = recorded('tf-landoverview.json');
		const features = body.features as Array<{ geometry: unknown }>;
		const items = simplifyTextForecast(body, true);
		expect(items.length).toBe(36);
		items.forEach((item, index) => {
			expect(item.geometry).toStrictEqual(features[index]!.geometry);
		});
	});

	it('gives null for an interval that MET does not send', () => {
		const body = {
			type: 'FeatureCollection',
			lang: 'no',
			features: [{ type: 'Feature', properties: { area: 'X', text: '' } }],
		};
		const [item] = simplifyTextForecast(body, false);
		expect(item).toStrictEqual({ lang: 'no', area: 'X', text: '', intervalStart: null, intervalEnd: null });
	});

	it('refuses an answer with no features list', () => {
		expect(() => simplifyTextForecast({ type: 'FeatureCollection' }, false)).toThrow();
	});
});
