// Ocean Forecast: the coverage and product it names, the answer for a point on land, and the
// simplified items (R-OC-01, R-OC-02, R-OC-03). The items are named and given units as Forecast
// items are (R-OUT-07, R-OUT-08). Each carries the requested coordinates, the returned ones and
// `snapped`, which is derived (R-OUT-06).

import { NodeOperationError } from 'n8n-workflow';
import type { IDataObject, INode } from 'n8n-workflow';
import { simplifyForecast } from './simplify';

/** The area Ocean Forecast covers, as the 422 description names it (R-ER-04). */
export const oceanCoverage = 'the seas of Northern and Western Europe';

/** The product of Oceanforecast, as R-OUT-04 names it in source. */
export const oceanProduct = 'oceanforecast/2.0';

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Whether a 200 answer is the one MET gives for a point on land: `properties.meta.error` is set
 * and `properties.timeseries` is empty (R-OC-02).
 */
export function isInlandAnswer(body: unknown): boolean {
	if (!isObject(body) || !isObject(body.properties)) {
		return false;
	}
	const meta = isObject(body.properties.meta) ? body.properties.meta : {};
	const steps = body.properties.timeseries;
	return meta.error !== undefined && meta.error !== null && Array.isArray(steps) && steps.length === 0;
}

/**
 * The input error for a point on land, which Simplified output gives in place of items (R-OC-02).
 * It is an input error, not an API error, because MET's answer is a success.
 */
export function oceanInlandError(node: INode, itemIndex?: number): NodeOperationError {
	return new NodeOperationError(node, 'There is no ocean forecast for this location', {
		description:
			'Ocean Forecast has data only for points at sea. Choose a point at sea or nearer the coast.',
		failure: { cause: 'configuration-invalid' },
		itemIndex,
	});
}

/**
 * Returns one simplified item for each time step of an Ocean Forecast answer, without `source`.
 * `requested` is the latitude and longitude as sent, after rounding. Each item holds the returned
 * coordinates from the geometry, the requested ones, and `snapped`, true when MET moved the point.
 */
export function simplifyOcean(
	body: unknown,
	requested: { latitude: number; longitude: number },
): IDataObject[] {
	const items = simplifyForecast(body);
	// simplifyForecast has checked that the geometry has coordinates.
	const coordinates = (body as { geometry: { coordinates: number[] } }).geometry.coordinates;
	const latitude = coordinates[1];
	const longitude = coordinates[0];
	const snapped = latitude !== requested.latitude || longitude !== requested.longitude;
	return items.map((item) => ({
		...item,
		requestedLatitude: requested.latitude,
		requestedLongitude: requested.longitude,
		snapped,
	}));
}
