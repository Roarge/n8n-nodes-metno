// Runs the MET Norway Weather node for one or more input items, with Output Simplified, a usable
// credential and MET's answers served by the test, where reading a parameter of an input item may
// throw an error made by the test. Used by expression-error.steps.mts and node-run.test.mts. See
// README.md in this directory. It is not a test file. Nothing here reaches the network.

import { ExpressionError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, loadWeatherNode, type NodeProperty } from '../ROA-11/package-loader.mts';
import {
	expectRecordedRequest,
	expectSimplified,
	pairedIndex,
	recordedAnswer,
	requestUrl,
	simplifiedItemsOf,
	type Answer,
	type Item,
} from '../ROA-71/harness.mts';

export { expectRecordedRequest, expectSimplified, pairedIndex, recordedAnswer, simplifiedItemsOf };
export type { Answer, Item };

const contact = 'https://vaerlogg.no/kontakt';

export const bergenFixture = 'test/fixtures/locationforecast/lf-compact-bergen.json';

export const expressionMessage = 'invalid syntax';
export const expressionDescription = 'The expression for Latitude could not be resolved';

/**
 * The expression error of the issue: an ExpressionError with the message "invalid syntax", the
 * description "The expression for Latitude could not be resolved" and the option parameter set to
 * "latitude". A new object on each call.
 */
export function makeExpressionError(): ExpressionError {
	return new ExpressionError(expressionMessage, {
		description: expressionDescription,
		parameter: 'latitude',
	});
}

/** A value that, when read, throws the error it holds instead of giving a value. */
export interface Throws {
	throws: unknown;
}

/** One setting of an input item: a parameter by display name and its value as typed, or a throw. */
export type Setting = [displayName: string, value: string | Throws];

/** The second input item of the scenarios, after Detail "Compact". */
export const bergenSettings: Array<[displayName: string, value: string]> = [
	['Detail', 'Compact'],
	['Latitude', '60.3913'],
	['Longitude', '5.3221'],
	['Altitude', '12'],
];

export interface RunSetup {
	resource: string;
	operation: string;
	/** One list of settings per input item, applied after Resource, Operation and Output. */
	items: Setting[][];
	/** Answers by position of the request. A request beyond them gets 404 with an empty body. */
	answers: Answer[];
	continueOnFail: boolean;
}

export interface RunResult {
	/** The URL of each request, in the order sent. */
	sent: string[];
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** Whether execute threw. */
	threw: boolean;
	/** What execute threw, if it threw. */
	failure?: unknown;
}

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isThrows(value: unknown): value is Throws {
	return isObject(value) && has(value, 'throws');
}

// The parameter values of one item, keyed by parameter name, as n8n holds them in the node. A
// parameter set to a throw throws its error whenever it is read.
class ItemParameters {
	private readonly values: Record<string, unknown> = {};
	private readonly throwers: Record<string, Throws> = {};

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
	// parameter its number. A throw is kept for the top-level parameter, which then throws.
	set(displayName: string, given: string | Throws): void {
		const { property, collection } = this.find(displayName);
		const name = String(property.name);
		if (isThrows(given)) {
			expect(collection, `parameter ${displayName} is at the top level`).toBeUndefined();
			this.throwers[name] = given;
			return;
		}
		let value: unknown = given;
		if (property.type === 'options') {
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
			value = (matches[0] as Record<string, unknown>).value;
		} else if (property.type === 'number') {
			value = Number(given);
		}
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
		const thrower = this.throwers[first as string];
		if (thrower !== undefined) {
			throw thrower.throws;
		}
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

/** Runs execute once with the settings, input items and answers given. */
export async function runNode(setup: RunSetup): Promise<RunResult> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const perItem = setup.items.map((settings) => {
		const parameters = new ItemParameters(properties as NodeProperty[]);
		parameters.set('Resource', setup.resource);
		parameters.set('Operation', setup.operation);
		parameters.set('Output', 'Simplified');
		for (const [displayName, given] of settings) {
			parameters.set(displayName, given);
		}
		return parameters;
	});
	expect(perItem.length, 'input items').toBeGreaterThan(0);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-73-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (perItem[0] as ItemParameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const result: RunResult = { sent: [], threw: false };

	const send = async (options: unknown): Promise<unknown> => {
		const position = result.sent.length;
		result.sent.push(requestUrl((options ?? {}) as Record<string, unknown>));
		const answer = setup.answers[position] ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
		return {
			statusCode: answer.statusCode,
			statusMessage: '',
			headers: { ...answer.headers },
			body: Buffer.from(answer.body),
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
		result.threw = true;
		result.failure = failure;
	}
	return result;
}

/** The items of a run that resolved. Fails when execute threw. */
export function outputItems(result: RunResult): Item[] {
	if (result.threw) {
		const message = result.failure instanceof Error ? result.failure.message : String(result.failure);
		expect.fail(`execute threw: ${message}`);
	}
	expect(result.items, 'the node has not run').toBeDefined();
	return result.items as Item[];
}

/**
 * Expects execute to have thrown exactly the object given, an ExpressionError with the issue's
 * description and a context whose parameter is latitude.
 */
export function expectThrownUnchanged(result: RunResult, thrown: unknown, label: string): void {
	expect(result.threw, `${label}: execute threw`).toBe(true);
	const failure = result.failure;
	const shown = failure instanceof Error ? `${failure.constructor.name}: ${failure.message}` : String(failure);
	expect(failure === thrown, `${label}: execute threw the very object read Latitude threw, not ${shown}`).toBe(true);
	expect(failure, `${label}: the class of the error`).toBeInstanceOf(ExpressionError);
	expect(failure instanceof NodeOperationError, `${label}: the error is no NodeOperationError`).toBe(false);
	const error = failure as ExpressionError;
	expect(error.message, `${label}: the message`).toBe(expressionMessage);
	expect(error.description, `${label}: the description`).toBe(expressionDescription);
	expect(error.context.parameter, `${label}: the parameter of the context`).toBe('latitude');
}

/**
 * Expects the run of scenario 2: one request, the recorded one, the error item first, paired with
 * input item 0, then the given simplified items, each paired with input item 1.
 */
export function expectErrorItemThenBergen(result: RunResult, expected: Item[], label: string): void {
	expect(result.sent.length, `${label}: requests sent`).toBe(1);
	expectRecordedRequest(result.sent[0], bergenFixture, `${label}: the request of the second input item`);
	const items = outputItems(result);
	expect(items.length, `${label}: output items`).toBeGreaterThan(0);
	expect(items[0]?.json, `${label}: the first output item`).toStrictEqual({ error: expressionMessage });
	expect(pairedIndex(items[0] as Item), `${label}: the first output item is paired with`).toBe(0);
	expectSimplified(items.slice(1), expected, 1, `${label}: the remaining output items`);
}
