// Selected Fields output (R-OUT-03). The Fields parameter names the simplified fields to keep. An
// item keeps only the named fields it has, and its source is added by the node as for any item.

import type { IDataObject } from 'n8n-workflow';

/** The names in Fields: split on commas, trimmed, and empty names dropped. */
export function fieldNames(text: string): string[] {
	return text
		.split(',')
		.map((name) => name.trim())
		.filter((name) => name !== '');
}

/**
 * The fields of a simplified item that are named, in the order of the names. A named field that
 * the item does not have is left out, so an absent field is not given as null.
 *
 * A named `units` is not copied as it is. It holds only the units of the other named fields the
 * item holds, so a named field without a unit gives no entry and `units` may be `{}` (R-OUT-08).
 */
export function pickFields(item: IDataObject, names: readonly string[]): IDataObject {
	const picked: IDataObject = {};
	for (const name of names) {
		if (name !== 'units' && Object.prototype.hasOwnProperty.call(item, name)) {
			picked[name] = item[name];
		}
	}
	const units = item.units;
	if (names.includes('units') && Object.prototype.hasOwnProperty.call(item, 'units') && isPlainObject(units)) {
		const kept: IDataObject = {};
		for (const name of Object.keys(picked)) {
			if (Object.prototype.hasOwnProperty.call(units, name)) {
				kept[name] = units[name];
			}
		}
		picked.units = kept;
	}
	return picked;
}

function isPlainObject(value: unknown): value is IDataObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
