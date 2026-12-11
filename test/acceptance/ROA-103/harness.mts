// Runs the MET Norway Weather node with Output Simplified, a usable credential, MET's answers served
// by the test, a fake Date and a 'node' static data kept from one run to the next. Used by
// pause.steps.mts and before-change.test.mts. See README.md in this directory. Nothing here reaches
// the network.

import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';
import {
	comparable,
	pairedIndex,
	recordedAnswer,
	recordedEntries,
	requestUrl,
	splitUrl,
	type Answer,
	type Item,
	type Setting,
} from '../ROA-71/harness.mts';

export { recordedAnswer, type Answer, type Item, type Setting };

const contact = 'https://vaerlogg.no/kontakt';

export const bergenFixture = 'test/fixtures/locationforecast/lf-compact-bergen.json';
export const limitingMessage = 'MET Norway is limiting requests from this n8n instance';
export const brMessage = 'The answer from MET Norway uses an unsupported Content-Encoding: br';

/** "Requests to MET Norway are paused until <time>". */
export function pauseMessage(until: string): string {
	return `Requests to MET Norway are paused until ${until}`;
}

// Answers

/** A 429: status 429, Content-Type text/plain;charset=UTF-8, no Retry-After, body 429. */
export function answer429(): Answer {
	const body = Buffer.from('429', 'utf8');
	return {
		statusCode: 429,
		headers: { 'content-type': 'text/plain;charset=UTF-8', 'content-length': String(body.length) },
		body,
	};
}

/** A 429 in br: as a 429, with Content-Encoding br and bytes the node does not decode. */
export function answer429InBr(): Answer {
	const body = Buffer.from([0x8b, 0x01, 0x80, 0x34, 0x32, 0x39, 0x03, 0xff, 0x00, 0x7a]);
	return {
		statusCode: 429,
		headers: {
			'content-type': 'text/plain;charset=UTF-8',
			'content-encoding': 'br',
			'content-length': String(body.length),
		},
		body,
	};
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
	// its value, or else by its name ignoring case. A number parameter gets its number, any other
	// the text.
	set(displayName: string, given: string): void {
		const { property, collection } = this.find(displayName);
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

/** The node of a scenario: its settings, its static data and the clock. */
export interface Session {
	resource: string;
	operation: string;
	continueOnFail: boolean;
	/** The 'node' static data as saved after the last run, written with JSON.stringify. */
	savedStaticData: string;
	/** The time the fake clock reads during the next run, such as 2026-12-03T12:00:00Z. */
	clock: string;
}

export function newSession(resource: string, operation: string, clock = ''): Session {
	return { resource, operation, continueOnFail: true, savedStaticData: '{}', clock };
}

export interface RunResult {
	/** The URL of each request, in the order sent. */
	sent: string[];
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** What execute threw, if it threw. */
	failure?: unknown;
}

/**
 * Runs execute once, at the session's clock, with one list of settings per input item. Each
 * request gets the answer at its position, or `rest` when there is none, or else 404 with an empty
 * body. The 'node' static data is given back as saved after the last run and saved again after
 * this one, failed or not.
 */
export async function runNode(
	session: Session,
	items: Setting[][],
	answers: Answer[],
	rest?: Answer,
): Promise<RunResult> {
	expect(session.clock, 'the scenario has not set the clock').not.toBe('');
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	expect(items.length, 'input items').toBeGreaterThan(0);

	const perItem = items.map((settings) => {
		const parameters = new ItemParameters(properties as NodeProperty[]);
		parameters.set('Resource', session.resource);
		parameters.set('Operation', session.operation);
		parameters.set('Output', 'Simplified');
		for (const [displayName, given] of settings) {
			parameters.set(displayName, given as string);
		}
		return parameters;
	});

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-103-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (perItem[0] as ItemParameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {
		node: JSON.parse(session.savedStaticData) as Record<string, unknown>,
	};
	const result: RunResult = { sent: [] };

	const send = async (options: unknown): Promise<unknown> => {
		const position = result.sent.length;
		result.sent.push(requestUrl((options ?? {}) as Record<string, unknown>));
		const answer = answers[position] ?? rest ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
		return {
			statusCode: answer.statusCode,
			statusMessage: '',
			headers: { ...answer.headers },
			body: Buffer.from(answer.body),
		};
	};

	const context = {
		getInputData: () => items.map(() => ({ json: {} })),
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...fallback: unknown[]) => {
			const parameters = perItem[itemIndex];
			if (parameters === undefined) {
				throw new Error(`No input item ${itemIndex}`);
			}
			return parameters.get(name, fallback);
		},
		getCredentials: async (type: string) => {
			if (type !== credential.name) {
				throw new NodeOperationError(inode, `Node does not have any credentials set for ${type}`);
			}
			return { [credential.contactField]: contact };
		},
		continueOnFail: () => session.continueOnFail,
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

	// Only Date is faked: it reads the session's clock and does not move during the run.
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(session.clock));
	try {
		const output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		expect(Array.isArray(output), 'execute gives a list of outputs').toBe(true);
		result.items = (output as unknown[]).flatMap((branch) => (Array.isArray(branch) ? (branch as Item[]) : []));
	} catch (failure) {
		result.failure = failure;
	} finally {
		vi.useRealTimers();
		session.savedStaticData = JSON.stringify(staticData.node ?? {});
	}
	return result;
}

// Inputs as the issue writes them

/** The settings of an input such as `Latitude 60.3913, Longitude 5.3221 and Altitude 12`. */
export function parseSettings(text: string): Setting[] {
	const settings: Setting[] = [];
	const pattern = /([A-Z][A-Za-z]*(?: [A-Z][A-Za-z]*)*) (?:"([^"]*)"|(-?\d+(?:\.\d+)?))/g;
	let match: RegExpExecArray | null;
	while ((match = pattern.exec(text)) !== null) {
		settings.push([match[1] as string, (match[2] ?? match[3]) as string]);
	}
	expect(settings.length, `settings in ${text}`).toBeGreaterThan(0);
	return settings;
}

/**
 * The settings of input items written as `<first>, then <second>, then <third>`. The first part
 * gives every item's common settings and the first item's own. A later part gives the values that
 * differ, by name, or as a bare value of the last parameter the first part names, such as
 * `Language "en" and County "46", then "50", then "18"`.
 */
export function parseInputs(text: string): Setting[][] {
	const [firstPart, ...laterParts] = text.split(', then ');
	const first = parseSettings(firstPart as string);
	const lastName = (first[first.length - 1] as Setting)[0];
	return [
		first,
		...laterParts.map((part) => {
			const bare = /^"([^"]*)"$/.exec(part.trim());
			const own: Setting[] = bare === null ? parseSettings(part) : [[lastName, bare[1] as string]];
			const merged = first.map(([name, value]): Setting => {
				const replaced = own.find(([ownName]) => ownName === name);
				return [name, replaced === undefined ? value : replaced[1]];
			});
			for (const setting of own) {
				if (!merged.some(([name]) => name === setting[0])) {
					merged.push(setting);
				}
			}
			return merged;
		}),
	];
}

/** The three input items of the Forecast row of scenario 2, Detail Compact on each. */
export const forecastRowInputs =
	'Detail "Compact" and Latitude 60.3913 Longitude 5.3221, then Latitude 59.9139 Longitude 10.7522, then Latitude 63.4305 Longitude 10.3951';

/** The three input items of the Weather Alert row of scenario 2. */
export const alertRowInputs = 'Language "en" and County "46", then "50", then "18"';

/** Scenario 1: the input with the URL of the recording. */
export const bergenSettings: Setting[] = [
	['Detail', 'Compact'],
	['Latitude', '60.3913'],
	['Longitude', '5.3221'],
	['Altitude', '12'],
];

// Reading the result

/** The items of a run that resolved. Fails when execute threw. */
export function outputItems(result: RunResult): Item[] {
	if (result.failure !== undefined) {
		const message = result.failure instanceof Error ? result.failure.message : String(result.failure);
		expect.fail(`execute threw: ${message}`);
	}
	expect(result.items, 'the node has not run').toBeDefined();
	return result.items as Item[];
}

/** Expects exactly this number of requests in the run. */
export function expectRequests(result: RunResult, count: number): void {
	expect(result.sent.length, 'requests sent in the run').toBe(count);
}

/** Expects the only request of the run to be Forecast Compact for latitude and longitude given. */
export function expectOnlyForecastRequest(result: RunResult, latitude: string, longitude: string): void {
	expectRequests(result, 1);
	const { path, query } = splitUrl(result.sent[0] as string);
	expect(path, 'the request path').toBe('https://api.met.no/weatherapi/locationforecast/2.0/compact');
	expect(query, 'the request query').toContain(`lat=${latitude}`);
	expect(query, 'the request query').toContain(`lon=${longitude}`);
}

/** Expects the output item at this position to be exactly {error: message}, paired with input n. */
export function expectErrorItem(items: Item[], position: number, message: string, pairedWith: number): void {
	const item = items[position];
	expect(item, `output item ${position + 1}`).toBeDefined();
	expect((item as Item).json, `output item ${position + 1}`).toStrictEqual({ error: message });
	expect(pairedIndex(item as Item), `output item ${position + 1} is paired with`).toBe(pairedWith);
}

/** Expects execute to have thrown an API error with exactly this message. */
export function expectApiError(result: RunResult, message: string): void {
	expect(result.failure, 'execute threw').toBeInstanceOf(NodeApiError);
	expect((result.failure as NodeApiError).message, 'the message of the error').toBe(message);
}

/**
 * The simplified items of the Bergen recording: what the node gives for the Bergen input alone,
 * with an empty store, Continue On Fail off, at 2026-12-03T21:18:29Z and the recording as answer.
 */
export async function simplifiedBergenItems(): Promise<Item[]> {
	const alone = newSession('Forecast', 'Get', '2026-12-03T21:18:29Z');
	alone.continueOnFail = false;
	const result = await runNode(alone, [bergenSettings], [recordedAnswer(bergenFixture)]);
	expectRequests(result, 1);
	expect(splitUrl(result.sent[0] as string), 'the request of the Bergen input alone').toStrictEqual(
		splitUrl('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=60.3913&lon=5.3221&altitude=12'),
	);
	const items = outputItems(result);
	expect(items.length, 'simplified items of lf-compact-bergen.json').toBe(recordedEntries(bergenFixture));
	for (const item of items) {
		expect(has(item.json, 'error'), 'an item of lf-compact-bergen.json holds error').toBe(false);
	}
	return items;
}

/**
 * Expects the items to be the simplified items given, in order, each with source.fromStore true and
 * paired with input item n. source.fetchedAt and source.fromStore are left out of the comparison.
 */
export function expectStoredItems(actual: Item[], expected: Item[], pairedWith: number): void {
	expect(actual.length, 'number of stored items').toBe(expected.length);
	const withoutFromStore = (item: Item): Record<string, unknown> => {
		const json = comparable(item);
		if (isObject(json.source)) {
			delete json.source.fromStore;
		}
		return json;
	};
	actual.forEach((item, index) => {
		const source = item.json.source;
		expect(isObject(source) ? source.fromStore : undefined, `stored item ${index + 1}: source.fromStore`).toBe(true);
		expect(withoutFromStore(item), `stored item ${index + 1}`).toStrictEqual(withoutFromStore(expected[index] as Item));
		expect(pairedIndex(item), `stored item ${index + 1} is paired with`).toBe(pairedWith);
	});
}
