// Reads the parameters of the MET Norway Weather node for given values, with the rules of
// test/acceptance/ROA-11/README.md: a parameter is shown when every key of displayOptions.show
// holds the current value and no key of displayOptions.hide does, keys starting with @ ignored.
// Used by text-forecast.steps.mts and forecast-type.test.mts. It is not a test.

import { expect } from 'vitest';
import { loadWeatherNode, type NodeProperty } from '../ROA-11/package-loader.mts';

export type { NodeProperty };

export async function nodeProperties(): Promise<NodeProperty[]> {
	const node = await loadWeatherNode();
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	return properties as NodeProperty[];
}

export function optionsOf(property: NodeProperty): Array<Record<string, unknown>> {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Array<Record<string, unknown>>;
}

// Parameter values keyed by parameter name. Values not set are the default of the shown parameter.
export class ShownParameters {
	private readonly values: Record<string, unknown> = {};

	constructor(private readonly properties: NodeProperty[]) {}

	value(name: string, depth = 0): unknown {
		if (Object.prototype.hasOwnProperty.call(this.values, name)) {
			return this.values[name];
		}
		const shown = this.properties.find((property) => property.name === name && this.isShown(property, depth));
		return shown === undefined ? undefined : shown.default;
	}

	isShown(property: NodeProperty, depth = 0): boolean {
		if (depth > 10) {
			return false;
		}
		for (const [key, allowed] of Object.entries(property.displayOptions?.show ?? {})) {
			if (!key.startsWith('@') && Array.isArray(allowed) && !allowed.includes(this.value(key, depth + 1))) {
				return false;
			}
		}
		for (const [key, hidden] of Object.entries(property.displayOptions?.hide ?? {})) {
			if (!key.startsWith('@') && Array.isArray(hidden) && hidden.includes(this.value(key, depth + 1))) {
				return false;
			}
		}
		return true;
	}

	// The top-level parameters with this display name that are shown for the values set so far.
	shown(displayName: string): NodeProperty[] {
		return this.properties.filter((property) => property.displayName === displayName && this.isShown(property));
	}

	only(displayName: string): NodeProperty {
		const shown = this.shown(displayName);
		expect(shown.length, `parameters named ${displayName} shown for the values set`).toBe(1);
		return shown[0] as NodeProperty;
	}

	// Chooses the option with this name in the one shown parameter with this display name.
	choose(displayName: string, optionName: string): void {
		const property = this.only(displayName);
		const option = optionsOf(property).find((candidate) => candidate.name === optionName);
		expect(option, `parameter ${displayName} offers no option ${optionName}`).toBeDefined();
		this.values[String(property.name)] = (option as Record<string, unknown>).value;
	}
}

// Resource Text Forecast and Operation Get, and Forecast Type when one is given.
export async function textForecastParameters(forecastType?: string): Promise<ShownParameters> {
	const parameters = new ShownParameters(await nodeProperties());
	parameters.choose('Resource', 'Text Forecast');
	parameters.choose('Operation', 'Get');
	if (forecastType !== undefined) {
		parameters.choose('Forecast Type', forecastType);
	}
	return parameters;
}
