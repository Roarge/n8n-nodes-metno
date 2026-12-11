// Runs the MET Norway Weather node for one or two input items, and polls the MET Norway Weather
// Alert Trigger once, with a usable credential and MET's answers served by the test. A parameter
// may be given by an expression as a number: the node then reads that JavaScript number. Used by
// refused.steps.mts and before-change.test.mts. See README.md in this directory. Nothing here
// reaches the network.

import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, loadWeatherNode, type NodeProperty } from '../ROA-11/package-loader.mts';
import { loadAlertTrigger, triggerDisplayName } from '../ROA-33/trigger-loader.mts';
import {
	expectRecordedRequest,
	expectSimplified,
	inputError,
	outputItems,
	pairedIndex,
	recordedAnswer,
	recordedEntries,
	requestUrl,
	type Answer,
	type Item,
} from '../ROA-71/harness.mts';

export { expectRecordedRequest, expectSimplified, inputError, outputItems, pairedIndex, recordedAnswer };
export type { Answer, Item };

const contact = 'https://vaerlogg.no/kontakt';

/** The message of the input error for a coordinate that is not plain dot-decimal (R-CO-03). */
export function dotMessage(parameter: string): string {
	return `${parameter} must be a finite number written with a dot as the decimal separator, such as 59.9139`;
}

/**
 * One setting: a parameter by display name and its value. A value given by an expression as the
 * number x is the JavaScript number x and is set as it is. Any other value is the text as written.
 */
export interface Setting {
	displayName: string;
	value: string | number;
	expression: boolean;
}

/**
 * The settings of an input as the issue writes it, such as `Latitude given by an expression as
 * the number 5.55e-17, Longitude 5.3221 and Detail "Compact"`.
 */
export function parseInput(text: string): Setting[] {
	const settings: Setting[] = [];
	let rest = text.trim();
	const part =
		/^([A-Z][A-Za-z ]*?) (?:given by an expression as the number (-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)|"([^"]*)"|(-?\d+(?:\.\d+)?))(, | and |$)/;
	while (rest !== '') {
		const match = part.exec(rest);
		expect(match, `the input part ${rest} of ${text}`).not.toBeNull();
		const [whole, displayName, expressionNumber, quoted, number] = match as RegExpExecArray;
		const expression = expressionNumber !== undefined;
		settings.push({
			displayName: displayName as string,
			value: expression ? Number(expressionNumber) : ((quoted ?? number) as string),
			expression,
		});
		rest = rest.slice(whole.length);
	}
	expect(settings.length, `settings of ${text}`).toBeGreaterThan(0);
	return settings;
}

// Parameters of a node

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The parameter values of one item, keyed by parameter name, as n8n holds them in the node.
class Parameters {
	private readonly values: Record<string, unknown> = {};

	constructor(private readonly properties: NodeProperty[]) {}

	value(name: string, depth = 0): unknown {
		if (has(this.values, name)) {
			return this.values[name];
		}
		const shown = this.properties.find((property) => property.name === name && this.isShown(property, depth));
		return shown === undefined ? undefined : structuredClone(shown.default);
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

	// The one shown parameter with this display name, at the top level or inside a shown collection.
	find(displayName: string): { property: NodeProperty; collection?: NodeProperty } {
		const found: Array<{ property: NodeProperty; collection?: NodeProperty }> = [];
		for (const property of this.properties) {
			if (!this.isShown(property)) {
				continue;
			}
			if (property.displayName === displayName) {
				found.push({ property });
			}
			if (property.type === 'collection' && Array.isArray(property.options)) {
				for (const child of property.options as NodeProperty[]) {
					if (child?.displayName === displayName) {
						found.push({ property: child, collection: property });
					}
				}
			}
		}
		expect(found.length, `parameters named ${displayName} shown for the values set so far`).toBe(1);
		return found[0] as { property: NodeProperty; collection?: NodeProperty };
	}

	// Resource, Operation and Output choose an option by its name, any other options parameter by
	// its value, or else by its name ignoring case. A string parameter gets the text, a number
	// parameter its number. A number given by an expression is kept as that number.
	set(setting: Setting): void {
		const { displayName, value: given, expression } = setting;
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (!expression && property.type === 'options') {
			expect(Array.isArray(property.options), `parameter ${displayName} has no options`).toBe(true);
			const options = property.options as Array<Record<string, unknown>>;
			const text = String(given);
			const byName = ['Resource', 'Operation', 'Output'].includes(displayName);
			let matches = byName
				? options.filter((option) => option.name === text)
				: options.filter((option) => option.value === text);
			if (!byName && matches.length === 0) {
				matches = options.filter((option) => String(option.name).toLowerCase() === text.toLowerCase());
			}
			expect(matches.length, `options of ${displayName} that match ${text}`).toBe(1);
			value = (matches[0] as Record<string, unknown>).value;
		} else if (!expression && property.type === 'number') {
			value = Number(given);
		}
		const name = String(property.name);
		if (collection === undefined) {
			this.values[name] = value;
		} else {
			const collectionName = String(collection.name);
			const current = this.value(collectionName);
			this.values[collectionName] = { ...(isObject(current) ? current : {}), [name]: value };
		}
	}

	get(path: string, rest: unknown[]): unknown {
		const [first, ...keys] = path.split('.');
		let current: unknown = this.value(first as string);
		for (const key of keys) {
			current = isObject(current) ? current[key] : undefined;
		}
		if (current === undefined) {
			if (rest.length > 0) {
				return rest[0];
			}
			throw new Error(`Could not get parameter ${path}`);
		}
		return current;
	}

	all(): Record<string, unknown> {
		return { ...this.values };
	}
}

// Serving MET's answers

function server(sent: string[], answer: Answer | undefined): (options: unknown) => Promise<unknown> {
	return async (options: unknown) => {
		sent.push(requestUrl((options ?? {}) as Record<string, unknown>));
		const served = answer ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
		return {
			statusCode: served.statusCode,
			statusMessage: '',
			headers: { ...served.headers },
			body: Buffer.from(served.body),
		};
	};
}

// Running the node

export interface RunSetup {
	resource: string;
	operation: string;
	/** One list of settings per input item, applied after Resource, Operation and Output. */
	items: Setting[][];
	/** The answer every request gets. Without one, a request gets 404 with an empty body. */
	answer?: Answer;
	continueOnFail: boolean;
}

export interface RunResult {
	/** The URL of each request, in the order sent. */
	sent: string[];
	/** Every item of every output, in order, when execute or poll resolved. */
	items?: Item[];
	/** What execute or poll threw, if it threw. */
	failure?: unknown;
}

/** Runs execute once with the settings, input items and answer given. */
export async function runNode(setup: RunSetup): Promise<RunResult> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const perItem = setup.items.map((settings) => {
		const parameters = new Parameters(properties as NodeProperty[]);
		parameters.set({ displayName: 'Resource', value: setup.resource, expression: false });
		parameters.set({ displayName: 'Operation', value: setup.operation, expression: false });
		parameters.set({ displayName: 'Output', value: 'Simplified', expression: false });
		for (const setting of settings) {
			parameters.set(setting);
		}
		return parameters;
	});
	expect(perItem.length, 'input items').toBeGreaterThan(0);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-105-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (perItem[0] as Parameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const result: RunResult = { sent: [] };
	const send = server(result.sent, setup.answer);

	const context = {
		getInputData: () => setup.items.map(() => ({ json: {} })),
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
			const parameters = perItem[itemIndex];
			if (parameters === undefined) {
				throw new Error(`No input item ${itemIndex}`);
			}
			return parameters.get(name, rest);
		},
		getCredentials: async (type: string) => {
			if (type !== credential.name) {
				throw new NodeOperationError(inode, `Node does not have any credentials set for ${type}`);
			}
			return { [credential.contactField]: contact };
		},
		continueOnFail: () => setup.continueOnFail,
		getWorkflowStaticData: (type: string) => {
			staticData[type] ??= {};
			return staticData[type];
		},
		getMode: () => 'manual',
		getTimezone: () => 'UTC',
		getExecutionCancelSignal: () => undefined,
		logger: { debug() {}, info() {}, warn() {}, error() {} },
		helpers: {
			httpRequest: async (options: unknown) => send(options),
			httpRequestWithAuthentication: async (_type: string, options: unknown) => send(options),
			returnJsonArray: (data: unknown) =>
				(Array.isArray(data) ? data : [data]).map((entry) =>
					entry !== null && typeof entry === 'object' && 'json' in entry ? entry : { json: entry },
				),
			constructExecutionMetaData: (data: unknown[], extra: { itemData: unknown }) =>
				data.map((entry) => ({ ...(entry as object), pairedItem: extra.itemData })),
		},
	};

	try {
		const output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		expect(Array.isArray(output), 'execute gives a list of outputs').toBe(true);
		result.items = (output as unknown[]).flatMap((branch) => (Array.isArray(branch) ? (branch as Item[]) : []));
	} catch (failure) {
		result.failure = failure;
	}
	return result;
}

// Polling the trigger

/** Polls the trigger once in trigger mode, with the settings, empty static data and the answer given. */
export async function pollTrigger(settings: Setting[], answer: Answer | undefined): Promise<RunResult> {
	vi.useRealTimers();
	const trigger = await loadAlertTrigger();
	const credential = await loadWeatherCredential();
	expect(typeof trigger.instance.poll, 'the trigger has no poll method').toBe('function');
	const properties = trigger.instance.description.properties;
	expect(Array.isArray(properties), 'the trigger description has no properties list').toBe(true);
	const parameters = new Parameters(properties as NodeProperty[]);
	for (const setting of settings) {
		parameters.set(setting);
	}

	const version = trigger.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-105-trigger',
		name: triggerDisplayName,
		type: `n8n-nodes-metno.${String(trigger.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const result: RunResult = { sent: [] };
	const send = server(result.sent, answer);

	const context = {
		getNodeParameter: (name: string, ...rest: unknown[]) => parameters.get(name, rest),
		getNode: () => inode,
		getCredentials: async (type: string) => {
			if (type !== credential.name) {
				throw new NodeOperationError(inode, `Node does not have any credentials set for ${type}`);
			}
			return { [credential.contactField]: contact };
		},
		getWorkflowStaticData: (type: string) => {
			staticData[type] ??= {};
			return staticData[type];
		},
		getMode: () => 'trigger',
		getActivationMode: () => 'activate',
		getTimezone: () => 'UTC',
		logger: { debug() {}, info() {}, warn() {}, error() {} },
		helpers: {
			httpRequest: async (options: unknown) => send(options),
			httpRequestWithAuthentication: async (_type: string, options: unknown) => send(options),
			returnJsonArray: (data: unknown) =>
				(Array.isArray(data) ? data : [data]).map((entry) =>
					entry !== null && typeof entry === 'object' && 'json' in entry ? entry : { json: entry },
				),
		},
	};

	try {
		const output = await (trigger.instance.poll as (this: unknown) => Promise<unknown>).call(context);
		result.items = Array.isArray(output)
			? (output as unknown[]).flatMap((branch) => (Array.isArray(branch) ? (branch as Item[]) : []))
			: [];
	} catch (failure) {
		result.failure = failure;
	}
	return result;
}

// Checks shared by the scenarios and the unit tests

/** No request was sent, and the run threw an input error with exactly this message. */
export function expectRefusedWith(result: RunResult, message: string, label: string): void {
	expect(result.sent, `${label}: requests sent`).toStrictEqual([]);
	expectInputErrorMessage(result, message, label);
}

/** The run threw an input error, a NodeOperationError that is no NodeApiError, with exactly this message. */
export function expectInputErrorMessage(result: RunResult, message: string, label: string): void {
	expect(result.failure, `${label}: the run threw`).toBeInstanceOf(NodeOperationError);
	expect(result.failure instanceof NodeApiError, `${label}: the error is no API error`).toBe(false);
	expect((result.failure as Error).message, `${label}: the message of the input error`).toBe(message);
}

/** Exactly one request was sent, and it is the recorded request of the answer. */
export function expectOnlySecondRequest(result: RunResult, answerFile: string, label: string): void {
	expect(result.sent.length, `${label}: requests sent`).toBe(1);
	expectRecordedRequest(result.sent[0], answerFile, `${label}: the request of the second input item`);
}

/** The first output item is exactly { error: message }, paired with input item 0. */
export function expectErrorItemFirst(result: RunResult, message: string, label: string): void {
	const items = outputItems(result);
	expect(items.length, `${label}: output items`).toBeGreaterThan(0);
	expect(items[0]?.json, `${label}: the first output item`).toStrictEqual({ error: message });
	expect(pairedIndex(items[0] as Item), `${label}: the first output item is paired with`).toBe(0);
}

/**
 * The simplified items of a recording for one input: what the node gives when it runs that input
 * alone, with Continue On Fail off and the recording as MET's answer. The run must send exactly
 * the recorded request, must not fail, and must give one item per time step of the recording.
 */
export async function simplifiedItemsOf(
	resource: string,
	operation: string,
	settings: Setting[],
	jsonFile: string,
): Promise<Item[]> {
	const alone = await runNode({
		resource,
		operation,
		items: [settings],
		answer: recordedAnswer(jsonFile),
		continueOnFail: false,
	});
	expect(alone.sent.length, `requests of the good input alone with ${jsonFile}`).toBe(1);
	expectRecordedRequest(alone.sent[0], jsonFile, `the good input alone with ${jsonFile}`);
	const items = outputItems(alone);
	expect(items.length, `simplified items of ${jsonFile}`).toBeGreaterThan(0);
	const entries = recordedEntries(jsonFile);
	if (entries !== undefined) {
		expect(items.length, `simplified items of ${jsonFile}, one per entry`).toBe(entries);
	}
	for (const item of items) {
		expect(has(item.json, 'error'), `an item of ${jsonFile} holds error`).toBe(false);
	}
	return items;
}

/** The output items after the first are the simplified items of the answer, each paired with 1. */
export async function expectRemainingSimplified(
	resource: string,
	operation: string,
	good: Setting[],
	answerFile: string,
	result: RunResult,
	label: string,
): Promise<void> {
	const items = outputItems(result);
	const expected = await simplifiedItemsOf(resource, operation, good, answerFile);
	expectSimplified(items.slice(1), expected, 1, `${label}: the remaining output items`);
}

// The rows of criterion 1 and the scenario of criterion 3, as the issue gives them.

export interface RefusalRow {
	resource: string;
	operation: string;
	input: string;
	parameter: string;
	answer: string;
}

export const forecastFixture = 'test/fixtures/locationforecast/lf-compact-bergen.json';

/** Criterion 1. */
export const exponentRows: RefusalRow[] = [
	{
		resource: 'Forecast',
		operation: 'Get',
		input: 'Latitude given by an expression as the number 5.55e-17, Longitude 5.3221 and Detail "Compact"',
		parameter: 'Latitude',
		answer: forecastFixture,
	},
	{
		resource: 'Forecast',
		operation: 'Get',
		input: 'Latitude 60.3913, Longitude given by an expression as the number 1e-7 and Detail "Compact"',
		parameter: 'Longitude',
		answer: forecastFixture,
	},
	{
		resource: 'Forecast',
		operation: 'Get',
		input: 'Latitude given by an expression as the number 1e21, Longitude 5.3221 and Detail "Compact"',
		parameter: 'Latitude',
		answer: forecastFixture,
	},
	{
		resource: 'Nowcast',
		operation: 'Get',
		input: 'Latitude given by an expression as the number 5.55e-17 and Longitude 5.3221',
		parameter: 'Latitude',
		answer: 'test/fixtures/nowcast/nc-complete-bergen.json',
	},
	{
		resource: 'Ocean Forecast',
		operation: 'Get',
		input: 'Latitude given by an expression as the number 5.55e-17 and Longitude 4.5',
		parameter: 'Latitude',
		answer: 'test/fixtures/oceanforecast/of-complete-sea.json',
	},
	{
		resource: 'Subseasonal Forecast',
		operation: 'Get',
		input: 'Latitude given by an expression as the number 5.55e-17 and Longitude 5.3221',
		parameter: 'Latitude',
		answer: 'test/fixtures/subseasonal/ss-complete-bergen.json',
	},
	{
		resource: 'Sun and Moon',
		operation: 'Get Sun Events',
		input:
			'Latitude given by an expression as the number 5.55e-17, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00"',
		parameter: 'Latitude',
		answer: 'test/fixtures/sunrise/sr-sun-bergen-winter.json',
	},
	{
		resource: 'Air Quality',
		operation: 'Get',
		input:
			'Location Type "Coordinates", Latitude given by an expression as the number 5.55e-17, Longitude 5.3221 and Area Class "Basic Statistical Unit"',
		parameter: 'Latitude',
		answer: 'test/fixtures/airqualityforecast/aq-point-bergen.json',
	},
];

/** Criterion 3. */
export const continueScenario = {
	resource: 'Forecast',
	operation: 'Get',
	refused: 'Latitude given by an expression as the number 5.55e-17, Longitude 5.3221 and Detail "Compact"',
	good: 'Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail "Compact"',
	answer: forecastFixture,
	message: dotMessage('Latitude'),
};
