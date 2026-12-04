// Turns a Locationforecast answer into simplified items, one per time step in MET's order
// (R-FC-02, R-FC-03, R-FC-05, R-OUT-07, R-OUT-08, R-OUT-09). A value is named by its path inside
// the step, without the segments data, instant, details and summary, and keeps MET's value. Only
// the values MET sent for a step are in its item. Each value with a unit in meta.units gets an
// entry in units, found by the last segment of its path.

import type { IDataObject } from 'n8n-workflow';

// Path segments that are left out of a name (R-OUT-07).
const droppedSegments = new Set(['data', 'instant', 'details', 'summary']);

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

/**
 * Returns one simplified item for each time step of a Locationforecast answer, without `source`.
 * An answer with no time steps gives no items. Throws when the answer lacks its geometry or its
 * time series.
 */
export function simplifyForecast(body: unknown): IDataObject[] {
	if (!isObject(body) || !isObject(body.geometry) || !isObject(body.properties)) {
		throw new Error('The answer from MET Norway has no forecast geometry');
	}
	const coordinates = body.geometry.coordinates;
	if (!Array.isArray(coordinates) || coordinates.length < 2) {
		throw new Error('The answer from MET Norway has no coordinates for the forecast');
	}
	const { properties } = body;
	if (!Array.isArray(properties.timeseries)) {
		throw new Error('The answer from MET Norway has no time series');
	}
	const meta = isObject(properties.meta) ? properties.meta : {};
	const metUnits = isObject(meta.units) ? meta.units : {};

	return (properties.timeseries as unknown[]).map((step) => {
		if (!isObject(step)) {
			throw new Error('The answer from MET Norway has a time step that is not an object');
		}
		const item: IDataObject = { time: step.time as IDataObject[string] };
		item.latitude = coordinates[1] as IDataObject[string];
		item.longitude = coordinates[0] as IDataObject[string];
		if (coordinates.length > 2) {
			item.altitude = coordinates[2] as IDataObject[string];
		}
		if (meta.updated_at !== undefined) {
			item.updated_at = meta.updated_at as IDataObject[string];
		}

		const units: IDataObject = {};
		if (isObject(step.data)) {
			addValues(step.data, [], item, units, metUnits);
		}
		item.units = units;
		return item;
	});
}

// Adds the values below `node` to the item. `path` holds the keys above `node`.
function addValues(
	node: Record<string, unknown>,
	path: string[],
	item: IDataObject,
	units: IDataObject,
	metUnits: Record<string, unknown>,
): void {
	for (const [key, value] of Object.entries(node)) {
		const keys = [...path, key];
		if (isObject(value)) {
			addValues(value, keys, item, units, metUnits);
			continue;
		}
		// Arrays and other values are kept as MET sent them.
		const segments = keys.filter((segment) => !droppedSegments.has(segment));
		const name = segments.length > 0 ? segments.join('_') : key;
		item[name] = value as IDataObject[string];
		const unit = hasOwn(metUnits, key) ? metUnits[key] : undefined;
		if (typeof unit === 'string') {
			units[name] = unit;
		}
	}
}
