// Subseasonal Forecast: its coverage and product, and its simplified items (R-SS-01). Each time
// step gives one item, with the 24-hour values and, where MET sends them, the 7-day values. The
// values are named and given units as Forecast items are (R-OUT-07, R-OUT-08), so the step
// simplification of Forecast is used unchanged.

import type { IDataObject } from 'n8n-workflow';
import { simplifyForecast } from './simplify';

/** The area Subseasonal Forecast covers, as the 422 description names it (R-ER-04). */
export const subseasonalCoverage = 'Norway, Sweden, Finland and Denmark';

/** The product of Subseasonal Forecast, as R-OUT-04 names it in source. */
export const subseasonalProduct = 'subseasonal/1.0';

/**
 * Returns one simplified item for each time step of a Subseasonal Forecast answer, without
 * `source`. A step without 7-day values gets no field whose name starts with next_7_days_.
 */
export function simplifySubseasonal(body: unknown): IDataObject[] {
	return simplifyForecast(body);
}
