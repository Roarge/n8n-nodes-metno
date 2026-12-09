// Runs the MET Norway Weather node for one or two input items, with a usable credential and MET's
// answers served by the test, where a request may fail on the network and reading Output or Fields
// of an input item may throw the expression error. Used by network-fault.steps.mts,
// expression-error.steps.mts and before-change.test.mts. See README.md in this directory. It is
// not a test file. Nothing here reaches the network.

import { ExpressionError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, loadWeatherNode, type NodeProperty } from '../ROA-11/package-loader.mts';
import { expectRecordedRequest, requestUrl } from '../ROA-71/harness.mts';
import {
	comparable,
	expectExactKeys,
	expectSameItems,
	failureMessage,
	outputItems,
	pairedIndex,
	recordedAnswer,
	settingsOf,
	type Answer,
	type Item,
	type Setting,
} from '../ROA-97/harness.mts';

export { comparable, expectExactKeys, expectSameItems, outputItems, pairedIndex, recordedAnswer, settingsOf };
export type { Answer, Item, Setting };

const contact = 'https://vaerlogg.no/kontakt';

export const bergenFixture = 'test/fixtures/locationforecast/lf-compact-bergen.json';

// The network fault

/** Stands for a request that fails on the network, in the place of an answer. */
export const networkFault = 'network fault';
export type Reply = Answer | typeof networkFault;

/** The failure of a request on the network: an Error "socket hang up" with code ECONNRESET. */
export function makeNetworkFailure(): Error {
	return Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
}

// The expression error

export const expressionMessage = 'invalid syntax';
export const expressionDescription = 'The expression could not be resolved';

/** The parameters whose reading may throw the expression error. */
export type ThrowingParameter = 'output' | 'fields';

/** The expression error of the issue for the parameter named. A new object on each call. */
export function makeExpressionError(parameter: ThrowingParameter): ExpressionError {
	return new ExpressionError(expressionMessage, { description: expressionDescription, parameter });
}

// Parameters of the node

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The parameter values of one item, keyed by parameter name, as n8n holds them in the node.
class ItemParameters {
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
	// its value, or else by its name ignoring case. A number parameter gets the number, any other
	// parameter the text.
	set(displayName: string, given: string): void {
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (property.type === 'options' || property.type === 'multiOptions') {
			expect(Array.isArray(property.options), `parameter ${displayName} has no options`).toBe(true);
			const options = property.options as Array<Record<string, unknown>>;
			const byName = ['Resource', 'Operation', 'Output'].includes(displayName);
			let matches = byName
				? options.filter((option) => option.name === given)
				: options.filter((option) => option.value === given);
			if (!byName && matches.length === 0) {
				matches = options.filter((option) => String(option.name).toLowerCase() === given.toLowerCase());
			}
			expect(matches.length, `options of ${displayName} that match ${given}`).toBe(1);
			const chosen = (matches[0] as Record<string, unknown>).value;
			value = property.type === 'multiOptions' ? [chosen] : chosen;
		} else if (property.type === 'number') {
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

// Running the node

/** One input item: its settings in order, and the parameter whose reading throws, if any. */
export interface InputItem {
	settings: Setting[];
	throwing?: ThrowingParameter;
}

export interface RunSetup {
	resource: string;
	operation: string;
	/** Settings every input item gets after Resource and Operation and before its own. */
	common: Setting[];
	items: InputItem[];
	/** Replies by position of the request. A request beyond them gets 404 with an empty body. */
	replies: Reply[];
	continueOnFail: boolean;
}

export interface RunResult {
	/** The URL of each request, in the order sent. */
	sent: string[];
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** What execute threw, if it threw. */
	failure?: unknown;
}

/** Runs execute once, with fresh static data, for the input items and replies given. */
export async function runNode(setup: RunSetup): Promise<RunResult> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	expect(setup.items.length, 'input items').toBeGreaterThan(0);

	const perItem = setup.items.map((input) => {
		const parameters = new ItemParameters(properties as NodeProperty[]);
		parameters.set('Resource', setup.resource);
		parameters.set('Operation', setup.operation);
		for (const [displayName, given] of [...setup.common, ...input.settings]) {
			parameters.set(displayName, given);
		}
		return parameters;
	});

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-101-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (perItem[0] as ItemParameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const result: RunResult = { sent: [] };

	const send = async (options: unknown): Promise<unknown> => {
		const position = result.sent.length;
		result.sent.push(requestUrl(isObject(options) ? options : {}));
		const reply = setup.replies[position] ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
		if (reply === networkFault) {
			throw makeNetworkFailure();
		}
		return {
			statusCode: reply.statusCode,
			statusMessage: '',
			headers: { ...reply.headers },
			body: Buffer.from(reply.body),
		};
	};

	const context = {
		getInputData: () => setup.items.map(() => ({ json: {} })),
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
			const parameters = perItem[itemIndex];
			if (parameters === undefined) {
				throw new Error(`No input item ${itemIndex}`);
			}
			const throwing = setup.items[itemIndex]?.throwing;
			if (throwing !== undefined && name.split('.')[0] === throwing) {
				throw makeExpressionError(throwing);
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

/** The items of a run that resolved. Fails when execute threw. */
export function itemsOf(result: RunResult, label: string): Item[] {
	return outputItems(result, label);
}

// Checks

/** Expects exactly n requests. */
export function expectRequests(result: RunResult, count: number, label: string): void {
	expect(result.sent.length, `${label}: requests sent`).toBe(count);
}

/** Expects exactly one request, the recorded request of lf-compact-bergen.json, query in any order. */
export function expectBergenRequestOnly(result: RunResult, label: string): void {
	expectRequests(result, 1, label);
	expectRecordedRequest(result.sent[0], bergenFixture, label);
}

/**
 * What the first input item alone gives with Continue On Fail off: a run with fresh static data,
 * the same settings, only that item, and its request failing on the network. When it fails, one
 * item { error: message of the failure }. Otherwise the items it outputs.
 */
export async function firstItemAloneAfterFault(
	setup: Pick<RunSetup, 'resource' | 'operation' | 'common'>,
	first: InputItem,
): Promise<Item[]> {
	const alone = await runNode({ ...setup, items: [first], replies: [networkFault], continueOnFail: false });
	if (alone.failure !== undefined) {
		return [{ json: { error: failureMessage(alone.failure) } }];
	}
	return itemsOf(alone, 'the first input item alone');
}

/**
 * Expects the output items paired with input item 0 to come first, and to be the expected ones:
 * the same json in order, source.fetchedAt left out. Gives how many they are.
 */
export function expectFirstItemOutput(items: Item[], expected: Item[], label: string): number {
	const first = items.filter((item) => pairedIndex(item) === 0);
	expect(
		first.map((item) => comparable(item)),
		`${label}: the output items paired with input item 0`,
	).toStrictEqual(expected.map((item) => comparable(item)));
	items.slice(0, first.length).forEach((item, index) => {
		expect(pairedIndex(item), `${label}: output item ${index + 1} is paired with`).toBe(0);
	});
	return first.length;
}

/** Expects the first output item to be exactly { error: invalid syntax }, paired with input item 0. */
export function expectExpressionErrorItem(items: Item[], label: string): void {
	expect(items.length, `${label}: output items`).toBeGreaterThan(0);
	const first = items[0] as Item;
	expect(first.json, `${label}: the first output item`).toStrictEqual({ error: expressionMessage });
	expect(pairedIndex(first), `${label}: the first output item is paired with`).toBe(0);
}

/** The output items after the first skip, which must number count and be paired with input item n. */
export function followingItems(items: Item[], skip: number, count: number, pairedWith: number, label: string): Item[] {
	const following = items.slice(skip);
	expect(following.length, `${label}: output items after those of input item 0`).toBe(count);
	following.forEach((item, index) => {
		expect(pairedIndex(item), `${label}: following item ${index + 1} is paired with`).toBe(pairedWith);
	});
	return following;
}

/** Expects each item to hold only the key error, with a text value. */
export function expectOnlyErrorText(items: Item[], label: string): void {
	items.forEach((item, index) => {
		expect(Object.keys(item.json), `${label}: the keys of item ${index + 1}`).toStrictEqual(['error']);
		expect(typeof item.json.error, `${label}: the error of item ${index + 1}`).toBe('string');
	});
}

/**
 * The simplified items of a recorded response: the items the node gives when it runs one input item
 * alone, with Output Simplified, Continue On Fail off and that response as MET's only answer. The
 * run must send one request, must not fail and must give at least one item, none with an error
 * key. When count is given, it must give exactly that many.
 */
export async function simplifiedItemsOf(
	resource: string,
	operation: string,
	settings: Setting[],
	name: string,
	count?: number,
): Promise<Item[]> {
	const label = `the simplified items of ${name}`;
	const alone = await runNode({
		resource,
		operation,
		common: [['Output', 'Simplified']],
		items: [{ settings }],
		replies: [recordedAnswer(name)],
		continueOnFail: false,
	});
	expectRequests(alone, 1, label);
	const items = itemsOf(alone, label);
	if (count === undefined) {
		expect(items.length, `${label}: number of items`).toBeGreaterThan(0);
	} else {
		expect(items.length, `${label}: number of items`).toBe(count);
	}
	for (const item of items) {
		expect(has(item.json, 'error'), `${label}: an item holds error`).toBe(false);
	}
	return items;
}

// Settings as the scenarios write them

/** The settings of a text such as Latitude 59.9139 and Longitude 10.7522, parts separated by a comma or and. */
export function settingsOfText(text: string): Setting[] {
	return settingsOf(text.replace(/ and /g, ', '));
}

// The rows of the scenarios

export interface NetworkRow {
	resource: string;
	operation: string;
	first: string;
	second: string;
	good: string;
	count: number;
}

/** The Examples of the Scenario Outline of criterion 1, as the issue gives them. */
export const networkRows: NetworkRow[] = [
	{
		resource: 'Forecast',
		operation: 'Get',
		first: 'Latitude 59.9139, Longitude 10.7522',
		second: 'Latitude 60.3913, Longitude 5.3221, Altitude 12',
		good: 'lf-compact-bergen',
		count: 83,
	},
	{
		resource: 'Nowcast',
		operation: 'Get',
		first: 'Latitude 59.9139, Longitude 10.7522',
		second: 'Latitude 60.3913, Longitude 5.3221',
		good: 'nc-complete-bergen',
		count: 23,
	},
	{
		resource: 'Sun and Moon',
		operation: 'Get Sun Events',
		first: 'Latitude 60.3913, Longitude 5.3221, Date "2026-12-05", Offset "+01:00"',
		second: 'Latitude 60.3913, Longitude 5.3221, Date "2026-12-04", Offset "+01:00"',
		good: 'sr-sun-bergen-winter',
		count: 4,
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		first: 'Language "en", County "46"',
		second: 'Language "en", Geographic Domain "marine"',
		good: 'ma-current-en-marine',
		count: 29,
	},
];

/** The input items of criterion 2: the same point twice. */
export const bergenPoint = 'Latitude 60.3913, Longitude 5.3221, Altitude 12';

/** The first and second input items of criteria 3 and 4, before Fields or Output. */
export const osloText = 'Latitude 59.9139 and Longitude 10.7522';
export const bergenText = 'Latitude 60.3913, Longitude 5.3221, Altitude 12';
