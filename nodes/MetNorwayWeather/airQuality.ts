// Air Quality: its coverage and product, the query it sends, the simplified items and the 400 answer
// that MET gives for a point outside Norway (R-AQ-01, R-AQ-03, R-AQ-04, R-AQ-05). Each entry of
// the answer becomes one item, hourly or daily alike, with its values named as MET names them.

import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import type { IDataObject, INode, JsonObject } from 'n8n-workflow';

/** The area Air Quality covers, as the 422 description names it (R-ER-04, R-AQ-05). */
export const airQualityCoverage = 'Norway';

/** The product of Airqualityforecast, as R-OUT-04 names it in source. */
export const airQualityProduct = 'airqualityforecast/0.1';

/** The area classes that MET accepts for a point, the first one being the default (R-AQ-01). */
export const airQualityAreaClasses = ['grunnkrets', 'fylke', 'kommune', 'delomrade'];

/**
 * The Area Class text of a point request, as R-AQ-01 names it: one of the four area classes. Any
 * other text throws an input error before a request is made (ROA-102).
 */
export function airQualityAreaClassText(node: INode, value: string, itemIndex?: number): string {
	if (!airQualityAreaClasses.includes(value)) {
		throw new NodeOperationError(
			node,
			'Area Class must be Basic Statistical Unit, County, Municipality or Subdistrict',
			{ itemIndex },
		);
	}
	return value;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The query that Air Quality sends, without the leading `?` (R-AQ-01). */
export interface AirQualityQuery {
	/** The location: coordinates with an area class, or a station alone. */
	location: string;
	/** The variable filter, only when one is given. */
	filter?: string;
}

/**
 * Builds the query for a point, `lat`, `lon` and `areaclass`, or for a station, `station` alone. A
 * variable is sent as `filter_vars` only when it is not empty (R-AQ-01).
 */
export function airQualityQuery(
	node: INode,
	target: { latitude: string; longitude: string; areaClass: string } | { station: string },
	variable: string,
	itemIndex?: number,
): string {
	let location: string;
	if ('station' in target) {
		const station = target.station.trim();
		if (station === '') {
			throw new NodeOperationError(node, 'Station must not be empty', { itemIndex });
		}
		location = `station=${encodeURIComponent(station)}`;
	} else {
		location = `lat=${target.latitude}&lon=${target.longitude}&areaclass=${encodeURIComponent(target.areaClass)}`;
	}
	const filter = variable.trim();
	return filter === '' ? location : `${location}&filter_vars=${encodeURIComponent(filter)}`;
}

/**
 * Returns one simplified item for each entry of `data.time`, in MET's order, without `source`.
 * Each item holds `from`, `to` and `reftime` (from `meta`), each variable's value under its name,
 * `units` for the variables that have one, the location fields from `meta.location` with the
 * coordinates as numbers, and `reasonVariables` and `reasonSources` only when the entry has a
 * reason (a null or absent reason gives neither). Throws when the answer has no time list.
 */
export function simplifyAirQuality(body: unknown): IDataObject[] {
	const data = isObject(body) && isObject(body.data) ? body.data : undefined;
	const meta = isObject(body) && isObject(body.meta) ? body.meta : undefined;
	const entries = data?.time;
	if (!Array.isArray(entries) || meta === undefined) {
		throw new Error('The answer from MET Norway has no air quality time list');
	}
	const location = isObject(meta.location) ? meta.location : {};

	return entries.map((entry) => {
		if (!isObject(entry)) {
			throw new Error('The answer from MET Norway has an entry that is not an object');
		}
		const item: IDataObject = {};
		const units: IDataObject = {};
		if (isObject(entry.variables)) {
			for (const [name, variable] of Object.entries(entry.variables)) {
				if (!isObject(variable)) {
					continue;
				}
				item[name] = variable.value as IDataObject[string];
				if (typeof variable.units === 'string') {
					units[name] = variable.units;
				}
			}
		}
		item.from = entry.from as IDataObject[string];
		item.to = entry.to as IDataObject[string];
		item.reftime = meta.reftime as IDataObject[string];
		item.units = units;
		if (isObject(entry.reason)) {
			item.reasonVariables = (Array.isArray(entry.reason.variables) ? entry.reason.variables : []) as IDataObject[string];
			item.reasonSources = (Array.isArray(entry.reason.sources) ? entry.reason.sources : []) as IDataObject[string];
		}
		item.locationName = location.name as IDataObject[string];
		item.areaclass = location.areaclass as IDataObject[string];
		item.areacode = location.areacode as IDataObject[string];
		item.path = location.path as IDataObject[string];
		item.latitude = Number(location.latitude);
		item.longitude = Number(location.longitude);
		return item;
	});
}

/**
 * The API error for a 400 whose JSON body has a `detail` text, which MET gives for a point outside
 * Norway or for another refused parameter (R-AQ-05). A detail that starts with `unknown location`
 * is reported as outside the area covered, with the coverage Norway. Any other detail is put into
 * the description. Returns undefined for any other answer, which then gets the general error.
 */
export function airQualityAreaError(
	node: INode,
	response: { statusCode: number; body: unknown },
	itemIndex?: number,
): NodeApiError | undefined {
	if (response.statusCode !== 400 || !isObject(response.body)) {
		return undefined;
	}
	const detail = response.body.detail;
	if (typeof detail !== 'string' || detail.trim() === '') {
		return undefined;
	}
	const text = detail.trim();
	if (text.startsWith('unknown location')) {
		return new NodeApiError(node, {} as JsonObject, {
			message: 'The location is outside the area covered by Air Quality',
			description: `${text}. Air Quality covers ${airQualityCoverage}.`,
			httpCode: '400',
			failure: { cause: 'configuration-invalid' },
			itemIndex,
		});
	}
	return new NodeApiError(node, {} as JsonObject, {
		message: 'MET Norway did not accept the request parameters',
		description: text,
		httpCode: '400',
		failure: { cause: 'configuration-invalid' },
		itemIndex,
	});
}
