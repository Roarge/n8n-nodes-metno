// Builds the query of Weather Alert Get Many and turns its answer into simplified items, one per
// feature in MET's order (R-AL-01, R-AL-04, R-AL-06, R-OUT-10, R-OUT-11). Each property of the
// feature is kept as MET sent it, except resources, altitude_above_sea_level and
// ceiling_above_sea_level (R-AL-06). The language, the alert period and the CAP link are copied
// from the top level of the answer, from when.interval and from the application/xml resource.

import { NodeOperationError, type IDataObject, type INode } from 'n8n-workflow';
import { prepareCoordinates } from './coordinates';

/** The product of Weather Alert Get Many, as R-OUT-04 names it in source (by path and version). */
export const alertsProduct = 'metalerts/2.0';

// Properties that a simplified alert item leaves out (R-AL-04, R-AL-06).
const leftOut = new Set(['resources', 'altitude_above_sea_level', 'ceiling_above_sea_level']);

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// A County of one or two digits (R-AL-02).
const countyForm = /^\d{1,2}$/;

/**
 * The County text of a Get Many request, padded to two digits (R-AL-02): `3` gives `03`. An
 * empty County gives an empty text, which is not sent. Any other value throws an input error
 * before a request is made.
 */
export function countyText(node: INode, value: string): string {
	const county = value.trim();
	if (county === '') {
		return '';
	}
	if (!countyForm.test(county)) {
		throw new NodeOperationError(
			node,
			'County must be one or two digits, such as 3 or 46, for one county',
		);
	}
	return county.padStart(2, '0');
}

/**
 * The Latitude and Longitude texts of a Get Many request (R-AL-03). Both empty gives undefined,
 * which means no point filter. One without the other throws an input error before a request is
 * made. The texts are returned as given; rounding is left to prepareCoordinates.
 */
export function pointText(
	node: INode,
	latitude: string,
	longitude: string,
): { latitude: string; longitude: string } | undefined {
	if (latitude === '' && longitude === '') {
		return undefined;
	}
	if (latitude === '' || longitude === '') {
		throw new NodeOperationError(
			node,
			'Latitude and Longitude must be given together: give both for a point, or leave both empty',
		);
	}
	return { latitude, longitude };
}

/**
 * The path of Weather Alert Get Many and of the alert trigger (R-AL-01, R-AL-04). The query holds
 * the language and each filter that is set, in the order of this function. `text` reads a
 * parameter as trimmed text, with the fallback when it is empty or null.
 */
export function alertCurrentPath(node: INode, text: (name: string, fallback?: string) => string): string {
	const language = alertLanguage(node, text('language', 'en'));
	const pairs: Array<[string, string]> = [['lang', language]];
	for (const [name, parameter] of [
		['event', 'event'],
		['incidentName', 'incidentName'],
	] as const) {
		const value = text(parameter);
		if (value !== '') {
			pairs.push([name, value]);
		}
	}
	const domain = geographicDomainText(node, text('geographicDomain'));
	if (domain !== '') {
		pairs.push(['geographicDomain', domain]);
	}
	const county = countyText(node, text('county'));
	if (county !== '') {
		pairs.push(['county', county]);
	}
	const point = pointText(node, text('latitude'), text('longitude'));
	if (point !== undefined) {
		const coordinates = prepareCoordinates(node, point.latitude, point.longitude);
		pairs.push(['lat', coordinates.latitude], ['lon', coordinates.longitude]);
	}
	const colour = text('riskMatrixColor').toLowerCase();
	if (colour !== '') {
		pairs.push(['riskMatrixColor', colour]);
	}

	return `/metalerts/2.0/current.json?${alertQuery(pairs)}`;
}

/**
 * The path of Weather Alert Get Examples and of the trigger's manual sample (R-AL-10). Only the
 * language is sent: no filter is part of MET's example request. A language other than en and no
 * throws an input error before a request is made (R-AL-01).
 */
export function alertExamplePath(node: INode, language: string): string {
	return `/metalerts/2.0/example.json?${alertQuery([['lang', alertLanguage(node, language)]])}`;
}

// The languages MET's MetAlerts documentation names (R-AL-01). Any other text is refused before a request.
const alertLanguages = new Set(['en', 'no']);

/**
 * The Language text of a request to MetAlerts, en or no (R-AL-01, R-AL-10). Any other text, the
 * empty text included, throws an input error before a request is made.
 */
export function alertLanguage(node: INode, value: string): string {
	if (!alertLanguages.has(value)) {
		throw new NodeOperationError(node, 'Language must be English or Norwegian for weather alerts');
	}
	return value;
}

// The Geographic Domains MET's MetAlerts documentation names (R-AL-01). The empty text means Any.
const geographicDomains = new Set(['land', 'marine']);

/**
 * The Geographic Domain text of a current.json request (R-AL-01): land, marine, or the empty text,
 * which sends no geographicDomain. Any other text throws an input error before a request is made.
 */
export function geographicDomainText(node: INode, value: string): string {
	if (value !== '' && !geographicDomains.has(value)) {
		throw new NodeOperationError(node, 'Geographic Domain must be Land or Marine, or Any');
	}
	return value;
}

/**
 * The query string for a Get Many request, from the pairs given in the order they are to be
 * sent. Each name and value is percent-encoded.
 */
export function alertQuery(pairs: Array<[string, string]>): string {
	return pairs
		.map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
		.join('&');
}

/**
 * Returns one simplified item for each feature of a current.json answer, without `source`. With
 * includeGeometry the item also holds the feature's geometry unchanged. An answer with no
 * features gives no items. Throws when the answer has no list of features.
 */
export function simplifyAlerts(body: unknown, includeGeometry: boolean): IDataObject[] {
	if (!isObject(body) || !Array.isArray(body.features)) {
		throw new Error('The answer from MET Norway has no list of alerts');
	}
	const lang = body.lang;

	return (body.features as unknown[]).map((feature) => {
		if (!isObject(feature) || !isObject(feature.properties)) {
			throw new Error('The answer from MET Norway has an alert without properties');
		}
		const item: IDataObject = {};
		for (const [key, value] of Object.entries(feature.properties)) {
			if (!leftOut.has(key)) {
				item[key] = value as IDataObject[string];
			}
		}
		if (lang !== undefined) {
			item.lang = lang as IDataObject[string];
		}

		const interval = isObject(feature.when) ? feature.when.interval : undefined;
		if (Array.isArray(interval)) {
			item.intervalStart = interval[0] as IDataObject[string];
			item.intervalEnd = interval[1] as IDataObject[string];
		}

		const capUrl = capResourceUri(feature.properties.resources);
		if (capUrl !== undefined) {
			item.capUrl = capUrl;
		}

		Object.assign(item, awarenessFields(feature.properties));

		if (includeGeometry) {
			item.geometry = feature.geometry as IDataObject[string];
		}
		return item;
	});
}

/**
 * The fields that split MET's awareness_level, such as `2; yellow; Moderate`, and awareness_type,
 * such as `10; rain`, at `; ` (R-AL-05). Numbers are numbers and the text is kept as MET sent it.
 * A value that does not split into the expected parts gives no fields.
 */
export function awarenessFields(properties: Record<string, unknown>): IDataObject {
	const fields: IDataObject = {};
	const level =
		typeof properties.awareness_level === 'string' ? properties.awareness_level.split('; ') : [];
	if (level.length === 3 && /^\d+$/.test(level[0] ?? '')) {
		fields.awarenessLevel = Number(level[0]);
		fields.awarenessColour = level[1];
		fields.awarenessLevelName = level[2];
	}
	const type =
		typeof properties.awareness_type === 'string' ? properties.awareness_type.split('; ') : [];
	if (type.length === 2 && /^\d+$/.test(type[0] ?? '')) {
		fields.awarenessTypeId = Number(type[0]);
		fields.awarenessTypeName = type[1];
	}
	return fields;
}

// The uri of the first application/xml resource, which is the CAP file. Undefined when there is none.
function capResourceUri(resources: unknown): string | undefined {
	if (!Array.isArray(resources)) {
		return undefined;
	}
	const cap = resources.find(
		(resource) => isObject(resource) && resource.mimeType === 'application/xml',
	);
	return isObject(cap) && typeof cap.uri === 'string' ? cap.uri : undefined;
}
