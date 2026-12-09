// Runs the MET Norway Weather node for one or two input items, with Output Simplified, a usable
// credential and MET's answers served by the test. An options parameter may be given by an
// expression: the node then reads the text as it is. Used by refused.steps.mts and
// before-change.test.mts. See README.md in this directory. Nothing here reaches the network.

import { type INode, NodeOperationError } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, loadWeatherNode, type NodeProperty } from '../ROA-11/package-loader.mts';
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

/**
 * One setting of an input item: a parameter by display name, its text, and whether the text is
 * given by an expression. An expression's text is what getNodeParameter returns, as it is.
 */
export interface Setting {
	displayName: string;
	value: string;
	expression: boolean;
}

/**
 * The settings of an input as the issue writes it, such as `Latitude 60.3913, Longitude 5.3221,
 * Altitude 12 and Detail given by an expression as "classic"`. A quoted value or a number is set
 * as its text.
 */
export function parseInput(text: string): Setting[] {
	const settings: Setting[] = [];
	let rest = text.trim();
	const part = /^([A-Z][A-Za-z ]*?) (given by an expression as "([^"]*)"|"([^"]*)"|(-?\d+(?:\.\d+)?))(, | and |$)/;
	while (rest !== '') {
		const match = part.exec(rest);
		expect(match, `the input part ${rest} of ${text}`).not.toBeNull();
		const [whole, displayName, , expressionText, quoted, number] = match as RegExpExecArray;
		const expression = expressionText !== undefined;
		settings.push({
			displayName: displayName as string,
			value: (expressionText ?? quoted ?? number) as string,
			expression,
		});
		rest = rest.slice(whole.length);
	}
	expect(settings.length, `settings of ${text}`).toBeGreaterThan(0);
	return settings;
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
	// its value, or else by its name ignoring case. A string parameter gets the text, a number
	// parameter its number. A text given by an expression is kept as the text, whatever the type.
	set(setting: Setting): void {
		const { displayName, value: given, expression } = setting;
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (!expression && property.type === 'options') {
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
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** What execute threw, if it threw. */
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
		const parameters = new ItemParameters(properties as NodeProperty[]);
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
		id: 'roa-102-node',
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
		result.sent.push(requestUrl((options ?? {}) as Record<string, unknown>));
		const answer = setup.answer ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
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
		result.failure = failure;
	}
	return result;
}

// Checks shared by the scenarios and the unit tests

/** No request was sent and execute threw an input error. Gives its message. */
export function expectRefused(result: RunResult, label: string): string {
	expect(result.sent, `${label}: requests sent`).toStrictEqual([]);
	return inputError(result, label).message;
}

/** The message of the input error the node gives for these settings alone, with Continue On Fail off. */
export async function refusalOf(resource: string, operation: string, settings: Setting[], answer: Answer): Promise<string> {
	const alone = await runNode({ resource, operation, items: [settings], answer, continueOnFail: false });
	return expectRefused(alone, 'the first input item alone');
}

/**
 * The simplified items of a recording for one input: what the node gives when it runs that input
 * alone, with Continue On Fail off and the recording as MET's answer. The run must send exactly
 * the recorded request, must not fail, and must give one item per feature or time step of the
 * recording where it has them.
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

/** What a run of criterion 4 was given. */
export interface TwoItemSetup {
	resource: string;
	operation: string;
	items: Setting[][];
}

/** Exactly one request was sent, and it is the recorded request of the answer. */
export function expectOnlySecondRequest(result: RunResult, answerFile: string, label: string): void {
	expect(result.sent.length, `${label}: requests sent`).toBe(1);
	expectRecordedRequest(result.sent[0], answerFile, `${label}: the request of the second input item`);
}

/**
 * The first output item is exactly { error: m }, paired with input item 0, where m is the message
 * of the input error the node gives for the first input item alone with Continue On Fail off.
 */
export async function expectErrorItemFirst(
	setup: TwoItemSetup,
	answerFile: string,
	result: RunResult,
	label: string,
): Promise<void> {
	const items = outputItems(result);
	expect(items.length, `${label}: output items`).toBeGreaterThan(0);
	const message = await refusalOf(
		setup.resource,
		setup.operation,
		setup.items[0] as Setting[],
		recordedAnswer(answerFile),
	);
	expect(items[0]?.json, `${label}: the first output item`).toStrictEqual({ error: message });
	expect(pairedIndex(items[0] as Item), `${label}: the first output item is paired with`).toBe(0);
}

/** The output items after the first are the simplified items of the answer, paired with 1. */
export async function expectRemainingSimplified(
	setup: TwoItemSetup,
	answerFile: string,
	result: RunResult,
	label: string,
): Promise<void> {
	const items = outputItems(result);
	const expected = await simplifiedItemsOf(setup.resource, setup.operation, setup.items[1] as Setting[], answerFile);
	expectSimplified(items.slice(1), expected, 1, `${label}: the remaining output items`);
}

// The rows of the scenarios, as the issue gives them.

export interface RefusalRow {
	resource: string;
	operation: string;
	input: string;
	answer: string;
}

const bergenPoint = 'Latitude 60.3913, Longitude 5.3221, Altitude 12';
const aqPoint = 'Location Type "Coordinates", Latitude 60.3913, Longitude 5.3221';
export const forecastFixture = 'test/fixtures/locationforecast/lf-compact-bergen.json';
export const airQualityFixture = 'test/fixtures/airqualityforecast/aq-point-bergen.json';
export const marineFixture = 'test/fixtures/metalerts/ma-current-en-marine.json';

/** Criterion 1. */
export const detailRows: RefusalRow[] = ['classic', 'status', '../../sunrise/3.0/sun'].map((detail) => ({
	resource: 'Forecast',
	operation: 'Get',
	input: `${bergenPoint} and Detail given by an expression as "${detail}"`,
	answer: forecastFixture,
}));

/** Criterion 2. */
export const areaClassRows: RefusalRow[] = ['postnummer', 'fylke,kommune'].map((areaClass) => ({
	resource: 'Air Quality',
	operation: 'Get',
	input: `${aqPoint} and Area Class given by an expression as "${areaClass}"`,
	answer: airQualityFixture,
}));

/** Criterion 3. */
export const languageRows: RefusalRow[] = ['de', 'sv'].map((language) => ({
	resource: 'Weather Alert',
	operation: 'Get Many',
	input: `Geographic Domain "marine" and Language given by an expression as "${language}"`,
	answer: marineFixture,
}));

export interface ContinueRow {
	resource: string;
	operation: string;
	refused: string;
	good: string;
	answer: string;
}

/** Criterion 4. */
export const continueRows: ContinueRow[] = [
	{
		resource: 'Forecast',
		operation: 'Get',
		refused: `${bergenPoint} and Detail given by an expression as "classic"`,
		good: `${bergenPoint} and Detail "Compact"`,
		answer: forecastFixture,
	},
	{
		resource: 'Air Quality',
		operation: 'Get',
		refused: `${aqPoint} and Area Class given by an expression as "postnummer"`,
		good: `${aqPoint} and Area Class "Basic Statistical Unit"`,
		answer: airQualityFixture,
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		refused: 'Geographic Domain "marine" and Language given by an expression as "de"',
		good: 'Geographic Domain "marine" and Language "en"',
		answer: marineFixture,
	},
];
