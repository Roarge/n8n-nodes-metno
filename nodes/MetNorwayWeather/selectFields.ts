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
 */
export function pickFields(item: IDataObject, names: readonly string[]): IDataObject {
	const picked: IDataObject = {};
	for (const name of names) {
		if (Object.prototype.hasOwnProperty.call(item, name)) {
			picked[name] = item[name];
		}
	}
	return picked;
}
