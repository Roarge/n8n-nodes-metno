// Unit tests for the Text Forecast request paths and simplified items (R-TX-01, R-TX-02, R-OUT-11).
// The acceptance tests of ROA-20 cover the node end to end; these cover the module directly.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const textForecastModule = '../nodes/MetNorwayWeather/textForecast.ts';

interface TextForecastModule {
	textForecastFile: (forecastType: string, language: string | undefined) => string;
	textForecastProduct: string;
	simplifyTextForecast: (
		body: unknown,
		options: { includeGeometry: boolean },
	) => Array<Record<string, unknown>>;
}

async function loadModule(): Promise<TextForecastModule> {
	return (await import(textForecastModule)) as TextForecastModule;
}

function readFixture(name: string): Record<string, unknown> {
	const path = new URL(`./fixtures/textforecast/${name}`, import.meta.url);
	return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
}

describe('Text Forecast request paths (R-TX-01)', () => {
	it.each([
		['landOverview', undefined, 'landoverview'],
		['coast', 'en', 'coast_en'],
		['coast', 'no', 'coast_no'],
		['sea', 'en', 'sea_en'],
		['sea', 'no', 'sea_no'],
		['seaWmo', undefined, 'sea_wmo'],
		['severeWeatherOutlook', undefined, 'severe-weather-outlook'],
	])('%s with language %s gives %s', async (forecastType, language, file) => {
		const { textForecastFile } = await loadModule();
		expect(textForecastFile(forecastType, language)).toBe(file);
	});

	it('uses the product textforecast/3.0 in source', async () => {
		const { textForecastProduct } = await loadModule();
		expect(textForecastProduct).toBe('textforecast/3.0');
	});
});

describe('Text Forecast simplified items (R-TX-02)', () => {
	it('gives one item per feature, with its properties as sent and its interval', async () => {
		const { simplifyTextForecast } = await loadModule();
		const items = simplifyTextForecast(readFixture('tf-sea-en.json'), { includeGeometry: false });
		expect(items.length).toBe(56);
		expect(items[0]).toMatchObject({
			area: 'Inner Skagerrak',
			text: 'West 6. Slight or moderate. Dry and good. ',
			wind_warning: '',
			ice_warning: '',
			polarlow_warning: '',
			intervalStart: '2026-12-03T22:00:00Z',
			intervalEnd: '2026-12-05T10:00:00Z',
			lang: 'en',
			lastChange: '2026-12-03T21:40:16Z',
		});
		expect(items[14]).toMatchObject({ area: 'C4', wind_warning: 'West gale 8 from Friday 18utc until 22utc' });
	});

	it('copies the top-level fields of the collection except type and features', async () => {
		const { simplifyTextForecast } = await loadModule();
		const body = readFixture('tf-sea-en.json');
		const items = simplifyTextForecast(body, { includeGeometry: false });
		for (const item of items) {
			expect(item.synoptic).toBe(body.synoptic);
			expect(item).not.toHaveProperty('type');
			expect(item).not.toHaveProperty('features');
		}
	});

	it('passes on a top-level field it has not seen before', async () => {
		const { simplifyTextForecast } = await loadModule();
		const body = { ...readFixture('tf-landoverview.json'), issuedBy: 'MET' };
		const items = simplifyTextForecast(body, { includeGeometry: false });
		expect(items.length).toBe(36);
		expect(items[0]).toMatchObject({ issuedBy: 'MET', lang: 'no' });
	});

	it('leaves out geometry unless it is asked for', async () => {
		const { simplifyTextForecast } = await loadModule();
		const body = readFixture('tf-sea-en.json');
		const plain = simplifyTextForecast(body, { includeGeometry: false });
		expect(plain.every((item) => !('geometry' in item))).toBe(true);
		const withGeometry = simplifyTextForecast(body, { includeGeometry: true });
		const features = body.features as Array<Record<string, unknown>>;
		withGeometry.forEach((item, index) => {
			expect(item.geometry).toStrictEqual(features[index]?.geometry);
		});
	});

	it('gives no items for a collection with no features', async () => {
		const { simplifyTextForecast } = await loadModule();
		expect(simplifyTextForecast({ type: 'FeatureCollection', features: [] }, { includeGeometry: false })).toEqual(
			[],
		);
	});
});
