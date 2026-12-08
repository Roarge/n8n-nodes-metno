// Test support for the ROA-94 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. It lists the parameters the MET Norway Weather node shows, runs the
// node for Weather Alert Get Examples with MET's answer served by the test, and checks what the
// scenarios check. Nothing here reaches the network.

import { NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, loadWeatherNode, type NodeProperty } from '../ROA-11/package-loader.mts';
import {
	contact,
	expectRequest,
	fixtureFeatures,
	fixtureIds,
	has,
	isObject,
	listOf,
	Parameters,
	recordedAnswer,
	requestUrl,
	response,
	type Answer,
	type Item,
} from '../ROA-34/harness.mts';

export { recordedAnswer, type Answer, type Item };

export const exampleFile = 'test/fixtures/metalerts/ma-example-en.json';
export const exampleAddress = 'https://api.met.no/weatherapi/metalerts/2.0/example.json';
export const geometryDescription =
	'Whether to add the geometry of each alert to its simplified item, e.g. for a map. Geometries are large.';

/** The rows of the Scenario Outline of criterion 1. */
export const parameterRows: ReadonlyArray<{ output: string; parameters: string }> = [
	{ output: 'Simplified', parameters: 'Output, Include Geometry and Language' },
	{ output: 'Raw', parameters: 'Output, Include Geometry and Language' },
	{ output: 'Selected Fields', parameters: 'Output, Fields, Include Geometry and Language' },
];

// Parameters

async function nodeProperties(): Promise<NodeProperty[]> {
	const node = await loadWeatherNode();
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has a properties list').toBe(true);
	return properties as NodeProperty[];
}

/** Resource, Operation and Output are chosen by option name. */
function parametersOf(properties: NodeProperty[]): Parameters {
	return new Parameters(properties, new Set(['Resource', 'Operation', 'Output']));
}

/** The display names of the shown top-level parameters, without Resource and Operation. */
export async function shownParameters(resource: string, operation: string, output: string): Promise<string[]> {
	const properties = await nodeProperties();
	const parameters = parametersOf(properties);
	parameters.set('Resource', resource);
	parameters.set('Operation', operation);
	parameters.set('Output', output);
	return properties
		.filter((property) => parameters.isShown(property))
		.map((property) => String(property.displayName))
		.filter((name) => name !== 'Resource' && name !== 'Operation');
}

export function expectSameNames(shown: string[], list: string, label: string): void {
	expect([...shown].sort(), `${label}: the parameters shown`).toStrictEqual(listOf(list).sort());
}

/** The one shown top-level parameter with this display name. */
export async function shownParameter(
	resource: string,
	operation: string,
	output: string,
	displayName: string,
): Promise<NodeProperty & { description?: unknown }> {
	const properties = await nodeProperties();
	const parameters = parametersOf(properties);
	parameters.set('Resource', resource);
	parameters.set('Operation', operation);
	parameters.set('Output', output);
	const found = properties.filter(
		(property) => property.displayName === displayName && parameters.isShown(property),
	);
	expect(found.length, `shown top-level parameters named ${displayName}`).toBe(1);
	return found[0] as NodeProperty & { description?: unknown };
}

/** Checks every row of criterion 1 for the Include Geometry parameter. */
export function expectIncludeGeometry(property: NodeProperty & { description?: unknown }, label: string): void {
	expect(property.type, `${label}: the type of Include Geometry`).toBe('boolean');
	expect(property.default, `${label}: the default of Include Geometry`).toBe(false);
	expect(property.name, `${label}: the name of Include Geometry`).toBe('includeGeometry');
	expect(property.description, `${label}: the description of Include Geometry`).toBe(geometryDescription);
}

// Running the node

export interface Run {
	// The options of each request, in the order sent.
	sent: Array<Record<string, unknown>>;
	output?: unknown;
	failure?: unknown;
}

/**
 * One MET Norway Weather node with Resource Weather Alert and Operation Get Examples. Its workflow
 * static data is kept from one run to the next, through JSON as n8n saves it. Every request of
 * every run gets the answer given.
 */
export class ExamplesNode {
	output?: string;
	includeGeometry?: boolean;
	language?: string;
	answer?: Answer;
	answerFile?: string;
	staticData: Record<string, Record<string, unknown>> = {};
	last?: Run;

	answerWith(file: string): Answer {
		this.answer = recordedAnswer(file);
		this.answerFile = file;
		return this.answer;
	}

	async run(): Promise<Run> {
		const node = await loadWeatherNode();
		const credential = await loadWeatherCredential();
		expect(typeof node.instance.execute, 'the node has an execute method').toBe('function');
		const properties = node.instance.description.properties;
		expect(Array.isArray(properties), 'the node description has a properties list').toBe(true);
		const parameters = parametersOf(properties as NodeProperty[]);
		parameters.set('Resource', 'Weather Alert');
		parameters.set('Operation', 'Get Examples');
		if (this.output !== undefined) {
			parameters.set('Output', this.output);
		}
		if (this.includeGeometry !== undefined) {
			parameters.set('Include Geometry', this.includeGeometry);
		}
		if (this.language !== undefined) {
			parameters.set('Language', this.language);
		}

		const version = node.instance.description.version;
		const inode: INode = {
			id: 'roa94-node',
			name: 'MET Norway Weather',
			type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
			typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
			position: [0, 0],
			parameters: parameters.all() as INode['parameters'],
			credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
		};
		const staticData = JSON.parse(JSON.stringify(this.staticData)) as Record<string, Record<string, unknown>>;
		const result: Run = { sent: [] };
		const answer = this.answer;
		const send = async (options: unknown) => {
			result.sent.push(isObject(options) ? options : {});
			if (answer === undefined) {
				throw new Error('The scenario gives MET no answer for this request');
			}
			return response(answer);
		};

		const context = {
			getInputData: () => [{ json: {} }],
			getNode: () => inode,
			getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
				if (itemIndex !== 0) {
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
			result.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		} catch (failure) {
			result.failure = failure;
		}
		// n8n saves static data as JSON, so only what survives JSON reaches the next run.
		this.staticData = JSON.parse(JSON.stringify(staticData)) as Record<string, Record<string, unknown>>;
		this.last = result;
		return result;
	}

	lastRun(): Run {
		expect(this.last, 'the node has run').toBeDefined();
		return this.last as Run;
	}
}

// The clock

/** Sets vitest's fake Date to the instant. Timers stay real. */
export function setClock(instant: string): void {
	expect(Number.isNaN(Date.parse(instant)), `${instant} is a time`).toBe(false);
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(instant));
}

export function restoreClock(): void {
	vi.useRealTimers();
}

// Reading a run

export function expectRequestCount(run: Run, count: number): void {
	expect(run.sent.length, 'requests sent').toBe(count);
}

/** Exactly one request, method absent or GET, to the address. */
export function expectOneGet(run: Run, address: string): void {
	expectRequestCount(run, 1);
	expectRequest(run.sent[0] as Record<string, unknown>, address);
}

/** The query of the one request, split on &, compared as raw text in any order. */
export function expectQuery(run: Run, list: string): void {
	expectRequestCount(run, 1);
	const url = requestUrl(run.sent[0] as Record<string, unknown>);
	const index = url.indexOf('?');
	const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	const pairs = query === '' ? [] : query.split('&');
	expect([...pairs].sort(), 'the query of the request').toStrictEqual(listOf(list).sort());
}

/** Every item of every output of execute, in order. An error thrown by execute fails. */
export function outputItems(run: Run): Item[] {
	if (run.failure !== undefined) {
		const message = run.failure instanceof Error ? run.failure.message : String(run.failure);
		expect.fail(`the run stopped with an error: ${message}`);
	}
	expect(Array.isArray(run.output), 'execute resolved to a list of outputs').toBe(true);
	const found: Item[] = [];
	for (const output of run.output as unknown[]) {
		expect(Array.isArray(output), 'an output of execute is a list of items').toBe(true);
		found.push(...(output as Item[]));
	}
	found.forEach((item, index) => {
		expect(isObject(item?.json), `the json of item ${index + 1} is an object`).toBe(true);
	});
	return found;
}

/** The count of items, and their ids in the order of the features of the recorded file. */
export function expectOnePerFeature(run: Run, count: number, file: string): Item[] {
	const found = outputItems(run);
	expect(found.length, 'items').toBe(count);
	const ids = fixtureIds(file);
	expect(ids.length, `features in ${file}`).toBe(count);
	expect(
		found.map((item) => item.json.id),
		'the ids of the items in order',
	).toStrictEqual(ids);
	return found;
}

/** Each item's geometry deep-equals the geometry of the feature at its position. */
export function expectGeometries(run: Run, count: number, file: string): void {
	const found = outputItems(run);
	expect(found.length, 'items').toBe(count);
	const features = fixtureFeatures(file);
	expect(features.length, `features in ${file}`).toBe(count);
	found.forEach((item, index) => {
		expect(has(item.json, 'geometry'), `item ${index + 1} has a field named geometry`).toBe(true);
		expect(item.json.geometry, `the geometry of item ${index + 1}`).toStrictEqual(
			(features[index] as Record<string, unknown>).geometry,
		);
	});
}

/** The first item's geometry has the type, and the first position of its first ring is the one given. */
export function expectFirstGeometry(run: Run, type: string, position: number[]): void {
	const found = outputItems(run);
	expect(found.length, 'items').toBeGreaterThan(0);
	const geometry = (found[0] as Item).json.geometry;
	expect(isObject(geometry), 'the first item holds a geometry object').toBe(true);
	const shape = geometry as Record<string, unknown>;
	expect(shape.type, 'the type of the first geometry').toBe(type);
	const rings = shape.coordinates;
	expect(Array.isArray(rings) && Array.isArray(rings[0]), 'the first geometry has a first ring').toBe(true);
	expect((rings as unknown[][])[0]?.[0], 'the first position of the first geometry').toStrictEqual(position);
}

/** No item holds a field with any of the names. */
export function expectNoField(run: Run, list: string): void {
	const found = outputItems(run);
	expect(found.length, 'items').toBeGreaterThan(0);
	for (const name of listOf(list)) {
		found.forEach((item, index) => {
			expect(has(item.json, name), `item ${index + 1} has a field named ${name}`).toBe(false);
		});
	}
}

/** Every item holds source.fromStore true. */
export function expectFromStore(run: Run): void {
	const found = outputItems(run);
	expect(found.length, 'items').toBeGreaterThan(0);
	found.forEach((item, index) => {
		expect(isObject(item.json.source), `item ${index + 1} holds a source object`).toBe(true);
		expect((item.json.source as Record<string, unknown>).fromStore, `source.fromStore of item ${index + 1}`).toBe(
			true,
		);
	});
}
