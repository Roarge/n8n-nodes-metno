// Text Forecast: the file requested for a forecast type and language (R-TX-01), and the simplified
// items, one per feature (R-TX-02, R-OUT-11). The properties of each feature are kept as MET sent
// them, and the top-level fields of the collection go on every item, except type and features.

import type { IDataObject } from 'n8n-workflow';

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * The file name, without .json, under /textforecast/3.0/ for a forecast type and a language.
 * Language is used only for coast and sea. Throws for a type or language not offered.
 */
export function textForecastFile(type: string, language: string): string {
	switch (type) {
		case 'landOverview':
			return 'landoverview';
		case 'seaWmo':
			return 'sea_wmo';
		case 'severeWeatherOutlook':
			return 'severe-weather-outlook';
		case 'coast':
		case 'sea':
			if (language === 'en' || language === 'no') {
				return `${type}_${language}`;
			}
			break;
		default:
			break;
	}
	throw new Error(`The Text Forecast type ${type} with language ${language} is not offered`);
}

/**
 * Returns one simplified item for each feature of a text forecast answer, in MET's order, without
 * `source`. Each item holds the properties of its feature as MET sent them, `intervalStart` and
 * `intervalEnd` from `when.interval` (null when MET does not send them), and the top-level fields of
 * the collection other than `type` and `features`. With includeGeometry, it also holds the feature's
 * `geometry`, unchanged. Throws when the answer has no features list.
 */
export function simplifyTextForecast(body: unknown, includeGeometry: boolean): IDataObject[] {
	if (!isObject(body) || !Array.isArray(body.features)) {
		throw new Error('The answer from MET Norway has no features list');
	}
	const collection: IDataObject = {};
	for (const [key, value] of Object.entries(body)) {
		if (key !== 'type' && key !== 'features') {
			collection[key] = value as IDataObject[string];
		}
	}

	return (body.features as unknown[]).map((feature) => {
		if (!isObject(feature)) {
			throw new Error('The answer from MET Norway has a feature that is not an object');
		}
		const properties = isObject(feature.properties) ? feature.properties : {};
		const when = isObject(feature.when) ? feature.when : {};
		const interval = Array.isArray(when.interval) ? when.interval : [];
		const item: IDataObject = {
			...collection,
			...(properties as IDataObject),
			intervalStart: (interval[0] ?? null) as IDataObject[string],
			intervalEnd: (interval[1] ?? null) as IDataObject[string],
		};
		if (includeGeometry) {
			item.geometry = (feature.geometry ?? null) as IDataObject[string];
		}
		return item;
	});
}
