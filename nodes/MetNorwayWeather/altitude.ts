import { NodeOperationError } from 'n8n-workflow';
import type { INode } from 'n8n-workflow';
import { roundToDecimalPlaces, toPlainDecimal } from './coordinates';

// MET wants Altitude in whole metres (R-CO-04).
const decimalPlaces = 0;

// MET states no range for Altitude. These bounds sit just outside the lowest and highest ground
// on Earth, so a typing slip such as 12000 is caught before it reaches MET (R-CO-04).
const lowest = -500;
const highest = 9000;

/**
 * Rounds Altitude to the nearest whole metre, halves away from zero, and checks the rounded value
 * against -500 to 9000 (R-CO-04). Returns the text that goes after `altitude=` in the query, or
 * undefined when no Altitude is given, in which case nothing is sent. Throws an input error when
 * the value is refused, before any request.
 */
export function prepareAltitude(
	node: INode,
	altitude: number | string | undefined,
): string | undefined {
	if (altitude === undefined || altitude === '') return undefined;
	const decimal = toPlainDecimal(altitude);
	if (decimal === undefined) {
		throw new NodeOperationError(
			node,
			'Altitude must be a finite number written with a dot as the decimal separator, ' +
				'such as 12',
		);
	}
	const rounded = roundToDecimalPlaces(decimal, decimalPlaces);
	const metres = Number(rounded);
	if (metres < lowest || metres > highest) {
		throw new NodeOperationError(
			node,
			`Altitude must be from ${lowest} to ${highest} metres once rounded to whole metres, ` +
				`got ${rounded}`,
		);
	}
	return rounded;
}
