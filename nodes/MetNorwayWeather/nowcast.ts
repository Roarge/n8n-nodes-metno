// Turns a Nowcast answer into simplified items (R-NC-01, R-NC-02, R-NC-03). The time steps and
// their values are named and given units as Forecast items are (R-OUT-07, R-OUT-08). Every item
// also carries radar_coverage, copied from properties.meta, which is not a unit and so is not in
// units. A step with no precipitation_rate, or with no values at all, still gives its item.

import type { IDataObject } from 'n8n-workflow';
import { simplifyForecast } from './simplify';

/** The product of Nowcast Get, as R-OUT-04 names it in source (by path and version). */
export const nowcastProduct = 'nowcast/2.0';

/** The area Nowcast covers, as the 422 description names it (R-ER-04). */
export const nowcastCoverage = 'Norway, Sweden, Finland and Denmark';

/**
 * Returns one simplified item for each time step of a Nowcast answer, without `source`. Each item
 * holds `radar_coverage`, which is null when MET sends none.
 */
export function simplifyNowcast(body: unknown): IDataObject[] {
	const items = simplifyForecast(body);
	const meta =
		body !== null && typeof body === 'object' && 'properties' in body
			? (body as { properties: { meta?: unknown } }).properties.meta
			: undefined;
	const coverage =
		meta !== null && typeof meta === 'object' && 'radar_coverage' in meta
			? (meta as { radar_coverage: unknown }).radar_coverage
			: undefined;
	const value = (typeof coverage === 'string' ? coverage : null) as IDataObject[string];
	return items.map((item) => ({ ...item, radar_coverage: value }));
}
