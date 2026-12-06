// Text Forecast: the request file for each Forecast Type and Language (R-TX-01), and the simplified
// items, one per feature, with its properties as MET sent them and the period it covers (R-TX-02,
// R-OUT-11).

import type { IDataObject } from 'n8n-workflow';

/** The product of Text Forecast, as R-OUT-04 names it in source. */
export const textForecastProduct = 'textforecast/3.0';

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * The file of the Text Forecast request for a Forecast Type, with the Language for Coast and Sea
 * (`en` or `no`). Throws for a Coast or Sea request without a Language of that kind.
 */
export function textForecastFile(forecastType: string, language: string | undefined): string {
	switch (forecastType) {
		case 'landOverview':
			return 'landoverview';
		case 'coast':
		case 'sea': {
			if (language !== 'en' && language !== 'no') {
				throw new Error('Language must be English or Norwegian for Coast and Sea');
			}
			return `${forecastType}_${language}`;
		}
		case 'seaWmo':
			return 'sea_wmo';
		case 'severeWeatherOutlook':
			return 'severe-weather-outlook';
		default:
			throw new Error(`Unknown Forecast Type ${forecastType}`);
	}
}

/**
 * Returns one simplified item for each feature of a Text Forecast answer, without `source`. Each
 * item holds the top-level fields of the collection other than `type` and `features`, then the
 * `intervalStart` and `intervalEnd` of the feature's `when.interval`, then every property of the
 * feature as MET sent it. With `includeGeometry`, the feature's `geometry` is added as it is.
 * An answer with no feature list gives no items.
 */
export function simplifyTextForecast(body: unknown, options: { includeGeometry: boolean }): IDataObject[] {
	if (!isObject(body) || !Array.isArray(body.features)) {
		return [];
	}
	const shared: IDataObject = {};
	for (const [key, value] of Object.entries(body)) {
		if (key !== 'type' && key !== 'features') {
			shared[key] = structuredClone(value) as IDataObject[string];
		}
	}
	return (body.features as unknown[]).map((feature) => {
		const item: IDataObject = structuredClone(shared);
		const found = isObject(feature) ? feature : {};
		const when = isObject(found.when) ? found.when : {};
		const interval = Array.isArray(when.interval) ? when.interval : [];
		if (interval[0] !== undefined) {
			item.intervalStart = interval[0] as IDataObject[string];
		}
		if (interval[1] !== undefined) {
			item.intervalEnd = interval[1] as IDataObject[string];
		}
		const properties = isObject(found.properties) ? found.properties : {};
		for (const [key, value] of Object.entries(properties)) {
			item[key] = structuredClone(value) as IDataObject[string];
		}
		if (options.includeGeometry && found.geometry !== undefined) {
			item.geometry = structuredClone(found.geometry) as IDataObject[string];
		}
		return item;
	});
}
