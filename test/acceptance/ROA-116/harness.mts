// Reads a parameter description of the MET Norway Weather Alert Trigger from its node description.
// Used by county.steps.mts and before-change.test.mts. It is not a test and defines no steps.
// No request is sent and no poll runs. See README.md in this directory.

import { expect } from 'vitest';
import { loadAlertTrigger } from '../ROA-33/trigger-loader.mts';

interface Property {
	displayName?: unknown;
	type?: unknown;
	description?: unknown;
	options?: unknown;
}

function collect(properties: unknown, displayName: string, found: Property[]): void {
	if (!Array.isArray(properties)) {
		return;
	}
	for (const property of properties as Property[]) {
		if (property === null || typeof property !== 'object') {
			continue;
		}
		if (property.displayName === displayName) {
			found.push(property);
		}
		if (property.type === 'collection' || property.type === 'fixedCollection') {
			collect(property.options, displayName, found);
			if (Array.isArray(property.options)) {
				for (const option of property.options as { values?: unknown }[]) {
					if (option !== null && typeof option === 'object') {
						collect(option.values, displayName, found);
					}
				}
			}
		}
	}
}

/**
 * The description of the one parameter of the trigger with the given display name, at the top level
 * or inside a collection.
 */
export async function triggerParameterDescription(displayName: string): Promise<unknown> {
	const trigger = await loadAlertTrigger();
	const properties = trigger.instance.description.properties;
	expect(Array.isArray(properties), 'the trigger description has no properties list').toBe(true);
	const found: Property[] = [];
	collect(properties, displayName, found);
	expect(found.length, `trigger parameters with display name ${displayName}`).toBe(1);
	return (found[0] as Property).description;
}
