// Test support for the ROA-35 acceptance tests. It is not a test file. See README.md in this
// directory. It finds every node and credential listed in package.json, reads their parameters
// and runs the MET Norway Weather node with a fake execution context. Nothing here reaches the
// network.

import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	readPackageJson,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';
import type { Answer } from '../ROA-32/harness.mts';

export type { NodeProperty };

export const usableContact = 'https://vaerlogg.no/kontakt';

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Everything listed in package.json

export interface ListedType {
	kind: 'node' | 'credential';
	file: string;
	/** The node description, or the credential instance itself. */
	description: Record<string, unknown>;
}

async function loadListed(entry: string, kind: 'node' | 'credential'): Promise<ListedType> {
	const pattern =
		kind === 'node'
			? /^dist\/(nodes\/(?:[A-Za-z0-9_-]+\/)*([A-Za-z0-9_]+)\.node)\.js$/
			: /^dist\/(credentials\/([A-Za-z0-9_]+)\.credentials)\.js$/;
	const match = pattern.exec(entry);
	expect(match, `package.json lists ${entry}`).not.toBeNull();
	const [, path, className] = match as RegExpExecArray;
	const file = `${path as string}.ts`;
	expect(existsSync(repoFile(file)), `${file} does not exist`).toBe(true);
	const loaded = (await import(/* @vite-ignore */ pathToFileURL(repoFile(file)).href)) as Record<string, unknown>;
	const Type = loaded[className as string];
	expect(typeof Type, `${file} exports no class ${String(className)}`).toBe('function');
	const instance = new (Type as new () => Record<string, unknown>)();
	const description = kind === 'node' ? instance.description : instance;
	expect(isObject(description), `${file} has a description`).toBe(true);
	return { kind, file, description: description as Record<string, unknown> };
}

/** Every node of n8n.nodes and every credential of n8n.credentials in package.json. */
export async function listedTypes(): Promise<ListedType[]> {
	const section = readPackageJson().n8n as Record<string, unknown>;
	expect(isObject(section), 'package.json has an n8n section').toBe(true);
	const types: ListedType[] = [];
	for (const [key, kind] of [
		['nodes', 'node'],
		['credentials', 'credential'],
	] as const) {
		const listed = section[key];
		expect(Array.isArray(listed), `package.json has an n8n.${key} list`).toBe(true);
		for (const entry of listed as unknown[]) {
			types.push(await loadListed(String(entry), kind));
		}
	}
	return types;
}

/** A parameter anywhere in a properties list, with where it was found. */
export interface FoundParameter {
	where: string;
	parameter: Record<string, unknown>;
}

/**
 * Every parameter of a properties list, including the parameters inside the options of a
 * collection and inside the values of each option of a fixedCollection, at any depth.
 */
export function allParameters(properties: unknown, where: string): FoundParameter[] {
	const found: FoundParameter[] = [];
	if (!Array.isArray(properties)) {
		return found;
	}
	for (const parameter of properties) {
		if (!isObject(parameter)) {
			continue;
		}
		const here = `${where} > ${String(parameter.displayName ?? parameter.name)}`;
		found.push({ where: here, parameter });
		if (parameter.type === 'collection' && Array.isArray(parameter.options)) {
			found.push(...allParameters(parameter.options, here));
		}
		if (parameter.type === 'fixedCollection' && Array.isArray(parameter.options)) {
			for (const group of parameter.options) {
				if (isObject(group)) {
					found.push(...allParameters(group.values, `${here} > ${String(group.displayName ?? group.name)}`));
				}
			}
		}
	}
	return found;
}

/** The options of an options or multiOptions parameter, each an object with a name. */
export function choicesOf(parameter: Record<string, unknown>): Array<Record<string, unknown>> {
	if ((parameter.type !== 'options' && parameter.type !== 'multiOptions') || !Array.isArray(parameter.options)) {
		return [];
	}
	return (parameter.options as unknown[]).filter(isObject);
}

// Parameters of the MET Norway Weather node for given values

export async function weatherProperties(): Promise<NodeProperty[]> {
	const node = await loadWeatherNode();
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	return properties as NodeProperty[];
}

/**
 * Parameter values keyed by name. A value not set is the default of the shown parameter. A
 * parameter is shown when every key of displayOptions.show holds the current value and no key of
 * displayOptions.hide does, keys starting with @ ignored.
 */
export class Parameters {
	private readonly values: Record<string, unknown> = {};

	constructor(readonly properties: NodeProperty[]) {}

	value(name: string, depth = 0): unknown {
		if (Object.prototype.hasOwnProperty.call(this.values, name)) {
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

	/** The top-level parameters shown for the values set so far. */
	shown(): NodeProperty[] {
		return this.properties.filter((property) => this.isShown(property));
	}

	/** The shown parameters, with the parameters inside shown collections, at any depth. */
	shownWithNested(): Array<Record<string, unknown>> {
		return allParameters(this.shown(), 'node').map((found) => found.parameter);
	}

	/** The one shown parameter with this display name, at the top level or inside a shown collection. */
	find(displayName: string): { property: NodeProperty; collection?: NodeProperty } {
		const found: Array<{ property: NodeProperty; collection?: NodeProperty }> = [];
		for (const property of this.shown()) {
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

	/**
	 * Resource, Operation and Output choose an option by its name. Another options parameter is
	 * chosen by value, or else by name ignoring case. A number parameter gets its number, any
	 * other parameter the text.
	 */
	set(displayName: string, given: string): void {
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (property.type === 'options') {
			expect(Array.isArray(property.options), `parameter ${displayName} has options`).toBe(true);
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

/** The parameters for a Resource and an Operation, both chosen by option name. */
export async function parametersFor(resource: string, operation: string): Promise<Parameters> {
	const parameters = new Parameters(await weatherProperties());
	parameters.set('Resource', resource);
	parameters.set('Operation', operation);
	return parameters;
}

// Running the node

/** One setting: a parameter by display name and its value as written. */
export type Setting = [displayName: string, value: string];

export interface RunSetup {
	resource: string;
	operation: string;
	/** One list of settings per input item, applied after Resource, Operation and Output Simplified. */
	items: Setting[][];
	/** The answer to a request, chosen from the request options the node passed. */
	answer: (request: unknown) => Answer;
	contact: string;
}

export interface RunResult {
	requests: unknown[];
	items?: unknown[];
	failure?: unknown;
}

/** Runs execute once, with Continue On Fail off. */
export async function runNode(setup: RunSetup): Promise<RunResult> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has an execute method').toBe('function');
	const properties = await weatherProperties();

	const perItem = setup.items.map((settings) => {
		const parameters = new Parameters(properties);
		parameters.set('Resource', setup.resource);
		parameters.set('Operation', setup.operation);
		parameters.set('Output', 'Simplified');
		for (const [displayName, given] of settings) {
			parameters.set(displayName, given);
		}
		return parameters;
	});

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-35-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (perItem[0] as Parameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const result: RunResult = { requests: [] };

	const send = async (request: unknown): Promise<unknown> => {
		result.requests.push(request);
		const answer = setup.answer(request);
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
			expect(type, 'the credential type the node asks for').toBe(credential.name);
			return { [credential.contactField]: setup.contact };
		},
		continueOnFail: () => false,
		getWorkflowStaticData: (type: string) => {
			staticData[type] ??= {};
			return staticData[type];
		},
		getMode: () => 'manual',
		getTimezone: () => 'UTC',
		getExecutionCancelSignal: () => undefined,
		logger: { debug() {}, info() {}, warn() {}, error() {} },
		helpers: {
			httpRequest: async (request: unknown) => send(request),
			httpRequestWithAuthentication: async (_type: unknown, request: unknown) => send(request),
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
		result.items = (output as unknown[]).flatMap((branch) => {
			expect(Array.isArray(branch), 'each output is a list of items').toBe(true);
			return branch as unknown[];
		});
	} catch (failure) {
		result.failure = failure;
	}
	return result;
}

/** The json of the first output item of a run that resolved. */
export function firstItemJson(result: RunResult): Record<string, unknown> {
	if (result.failure !== undefined) {
		const message = result.failure instanceof Error ? result.failure.message : String(result.failure);
		expect.fail(`execute threw: ${message}`);
	}
	const first = (result.items ?? [])[0];
	expect(isObject(first) && isObject(first.json), 'the first item has a json object').toBe(true);
	return (first as { json: Record<string, unknown> }).json;
}

// Words

/** The words R-UI-03 keeps out, in any letter case and with or without a plural s. */
export const alarmingWords = /\b(?:errors?|problems?|failures?|mistakes?)\b/i;

/** Whether text contains a phrase, ignoring letter case. */
export function containsPhrase(text: unknown, phrase: string): boolean {
	return typeof text === 'string' && text.toLowerCase().includes(phrase.toLowerCase());
}

export { isObject };
