// Step definitions for test/acceptance/ROA-25/store.feature (R-CA-01 to R-CA-05 and R-CA-11).
// See README.md in this directory for what the tests rely on.
//
// The node is found as in ROA-11 and run with a fake execution context of its own here. Each
// workflow node has its own workflow static data, kept as JSON text between runs, as n8n saves it.
// The entries of a store are read with storedEntries from nodes/MetNorwayWeather/store.ts, so the
// layout inside static data stays the implementer's choice. The clock is vitest's fake Date.
// Nothing here reaches the network.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { NodeOperationError, type INode } from 'n8n-workflow';
import { After, Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';
const headerValue = '("[^"]*"|\\(header absent\\))';
const storeModule = 'nodes/MetNorwayWeather/store.ts';

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

interface SentRequest {
	node: string;
	options: Record<string, unknown>;
}

// Values as the scenario gives them, keyed by display name. Option values are option names.
type Settings = Record<string, string | number>;

interface WorkflowNode {
	name: string;
	settings: Settings;
	// The node's workflow static data as JSON text, as it was saved after the last run.
	staticData: string;
}

interface Roa25 {
	nodes: Map<string, WorkflowNode>;
	current: string;
	globalStaticData: string;
	sent: SentRequest[];
	clock?: string;
	fakeClock: boolean;
	pendingRun: boolean;
	ran: boolean;
	output?: unknown;
	failure?: unknown;
	saveFailure?: unknown;
	before?: StoredEntry[];
}

interface State {
	roa25?: Roa25;
}

// What storedEntries gives for one entry. See README.md.
interface StoredEntry {
	url?: unknown;
	body?: unknown;
	status?: unknown;
	lastModified?: unknown;
	fetchedAt?: unknown;
	expires?: unknown;
	date?: unknown;
	receivedAt?: unknown;
	revalidatedAt?: unknown;
	nextAllowedAt?: unknown;
}

const defaultNode = 'MET Norway Weather';

function stateOf(state: State): Roa25 {
	state.roa25 ??= {
		nodes: new Map(),
		current: defaultNode,
		globalStaticData: '{}',
		sent: [],
		fakeClock: false,
		pendingRun: false,
		ran: false,
	};
	return state.roa25;
}

function addNode(roa25: Roa25, name: string, settings: Settings): void {
	roa25.nodes.set(name, { name, settings, staticData: '{}' });
	roa25.current = name;
}

function currentNode(roa25: Roa25): WorkflowNode {
	const node = roa25.nodes.get(roa25.current);
	expect(node, 'no MET Norway Weather node has been set up').toBeDefined();
	return node as WorkflowNode;
}

// The clock

function setClock(roa25: Roa25, at: string): void {
	if (!vi.isFakeTimers()) {
		vi.useFakeTimers({ toFake: ['Date'] });
	}
	roa25.fakeClock = true;
	roa25.clock = at;
	vi.setSystemTime(new Date(at));
}

After(async (state: State) => {
	if (state.roa25?.fakeClock === true) {
		vi.useRealTimers();
		state.roa25.fakeClock = false;
	}
});

// Recorded responses and answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

// A file under test/fixtures/ found by its name, such as lf-compact-bergen.json.
function fixturePath(name: string): string {
	for (const dir of readdirSync(repoFile('test/fixtures'), { withFileTypes: true })) {
		if (dir.isDirectory() && existsSync(repoFile(`test/fixtures/${dir.name}/${name}`))) {
			return `test/fixtures/${dir.name}/${name}`;
		}
	}
	throw new Error(`No recorded file named ${name} under test/fixtures/`);
}

function fixtureMeta(recording: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(fixturePath(`${recording}.meta.json`)), 'utf8')) as FixtureMeta;
}

function fixtureBytes(file: string): Buffer {
	return readFileSync(repoFile(fixturePath(file)));
}

function parsedFixture(file: string): unknown {
	return JSON.parse(fixtureBytes(file).toString('utf8')) as unknown;
}

// An answer with these headers, the body gzip-compressed when content-encoding is gzip, and
// content-length set to the length of the bytes sent.
function answerOf(statusCode: number, headers: Record<string, string>, plain: Buffer): Answer {
	const sent = { ...headers };
	const body = sent['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	sent['content-length'] = String(body.length);
	return { statusCode, headers: sent, body };
}

function recordedAnswer(recording: string): Answer {
	const meta = fixtureMeta(recording);
	return answerOf(meta.response.status, meta.response.headers, fixtureBytes(`${recording}.json`));
}

function plainTextAnswer(statusCode: number, contentType: string, text: string): Answer {
	return answerOf(statusCode, { 'content-type': contentType }, Buffer.from(text, 'utf8'));
}

// A header value from the scenario: a quoted text, or (header absent).
function headerOf(given: string): string | undefined {
	return given.startsWith('"') ? given.slice(1, -1) : undefined;
}

function describedAnswer(file: string, headers: Record<string, string | undefined>): Answer {
	const sent: Record<string, string> = { 'content-type': 'application/json' };
	for (const [name, value] of Object.entries(headers)) {
		if (value !== undefined) {
			sent[name] = value;
		}
	}
	return answerOf(200, sent, fixtureBytes(file));
}

// Parameters of the node

function optionsOf(property: NodeProperty): Array<Record<string, unknown>> {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Array<Record<string, unknown>>;
}

// The parameter values of the node, keyed by parameter name, as n8n holds them.
class NodeParameters {
	private readonly values: Record<string, unknown> = {};

	constructor(private readonly properties: NodeProperty[]) {}

	has(name: string): boolean {
		return Object.prototype.hasOwnProperty.call(this.values, name);
	}

	value(name: string, depth = 0): unknown {
		if (this.has(name)) {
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

	// Sets a parameter given by display name. An option is the one with that name, else the one
	// with that value, else the one with that name ignoring case. A text field gets the text and
	// any other field a number.
	setByDisplayName(displayName: string, given: string | number): void {
		const shown = this.properties.filter(
			(property) => property.displayName === displayName && this.isShown(property),
		);
		expect(shown.length, `parameters named ${displayName} shown for this Resource and Operation`).toBe(1);
		const property = shown[0] as NodeProperty;
		const name = String(property.name);
		if (property.type === 'options') {
			const text = String(given);
			const options = optionsOf(property);
			const option =
				options.find((candidate) => candidate.name === text) ??
				options.find((candidate) => candidate.value === text) ??
				options.find((candidate) => String(candidate.name).toLowerCase() === text.toLowerCase());
			expect(option, `parameter ${displayName} offers no option ${text}`).toBeDefined();
			this.values[name] = (option as Record<string, unknown>).value;
		} else if (property.type === 'string') {
			this.values[name] = String(given);
		} else {
			this.values[name] = typeof given === 'number' ? given : Number(given);
		}
	}

	all(): Record<string, unknown> {
		return { ...this.values };
	}

	get(path: string, fallback: unknown, hasFallback: boolean): unknown {
		const [first, ...rest] = path.split('.');
		let current: unknown = this.value(first as string);
		for (const key of rest) {
			current =
				current !== null && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined;
		}
		if (current === undefined) {
			if (hasFallback) {
				return fallback;
			}
			throw new Error(`Could not get parameter ${path}`);
		}
		return current;
	}
}

const settingOrder = ['Resource', 'Operation', 'Detail', 'Language', 'Latitude', 'Longitude', 'Altitude'];

// Running the node

async function runNode(roa25: Roa25, workflowNode: WorkflowNode, answer: Answer): Promise<void> {
	roa25.pendingRun = false;
	roa25.ran = true;
	roa25.output = undefined;
	roa25.failure = undefined;
	roa25.saveFailure = undefined;
	expect(roa25.clock, 'the scenario has not set the clock').toBeDefined();
	setClock(roa25, roa25.clock as string);

	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const parameters = new NodeParameters(properties as NodeProperty[]);
	for (const displayName of settingOrder) {
		const given = workflowNode.settings[displayName];
		if (given !== undefined) {
			parameters.setByDisplayName(displayName, given);
		}
	}

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: `roa-25-${workflowNode.name.replace(/\W+/g, '-').toLowerCase()}`,
		name: workflowNode.name,
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};

	const staticData: Record<string, Record<string, unknown>> = {
		node: JSON.parse(workflowNode.staticData) as Record<string, unknown>,
		global: JSON.parse(roa25.globalStaticData) as Record<string, unknown>,
	};

	const send = async (options: unknown): Promise<unknown> => {
		roa25.sent.push({ node: workflowNode.name, options: (options ?? {}) as Record<string, unknown> });
		return {
			statusCode: answer.statusCode,
			statusMessage: '',
			headers: { ...answer.headers },
			body: Buffer.from(answer.body),
		};
	};

	const context = {
		getInputData: () => [{ json: {} }],
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
			if (itemIndex !== 0) {
				throw new Error(`No input item ${itemIndex}`);
			}
			return parameters.get(name, rest[0], rest.length > 0);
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
		roa25.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		roa25.failure = failure;
	}

	// n8n saves static data as JSON, whether or not the node failed.
	try {
		workflowNode.staticData = JSON.stringify(staticData.node ?? {});
		roa25.globalStaticData = JSON.stringify(staticData.global ?? {});
	} catch (failure) {
		roa25.saveFailure = failure;
	}
}

async function answerPendingRun(roa25: Roa25, answer: Answer): Promise<void> {
	expect(roa25.pendingRun, 'the node was not started before MET answered').toBe(true);
	await runNode(roa25, currentNode(roa25), answer);
}

// Reading the store

function failureText(roa25: Roa25): string {
	const failure = roa25.failure as { message?: unknown } | undefined;
	return failure === undefined ? '' : ` (the node failed: ${String(failure.message ?? failure)})`;
}

async function entriesOf(roa25: Roa25, workflowNode: WorkflowNode): Promise<StoredEntry[]> {
	expect(roa25.ran, 'the node has not run').toBe(true);
	expect(roa25.saveFailure, 'the static data of the node could not be saved as JSON').toBeUndefined();
	const store = (await import(pathToFileURL(repoFile(storeModule)).href)) as { storedEntries?: unknown };
	expect(typeof store.storedEntries, `${storeModule} exports a function storedEntries`).toBe('function');
	const entries = (store.storedEntries as (staticData: unknown) => unknown)(JSON.parse(workflowNode.staticData));
	expect(Array.isArray(entries), 'storedEntries returns an array').toBe(true);
	for (const entry of entries as unknown[]) {
		expect(entry !== null && typeof entry === 'object', 'each stored entry is an object').toBe(true);
	}
	return entries as StoredEntry[];
}

async function onlyEntry(roa25: Roa25, workflowNode = currentNode(roa25)): Promise<StoredEntry> {
	const entries = await entriesOf(roa25, workflowNode);
	expect(entries.length, `number of entries in the store of ${workflowNode.name}${failureText(roa25)}`).toBe(1);
	return entries[0] as StoredEntry;
}

function instantOf(value: unknown, what: string): number {
	const valid = typeof value === 'number' || typeof value === 'string';
	expect(valid, `${what} is a string or a number`).toBe(true);
	const time = typeof value === 'number' ? value : Date.parse(value as string);
	expect(Number.isFinite(time), `${what} is a readable time`).toBe(true);
	return time;
}

function expectInstant(value: unknown, at: string, what: string): void {
	expect(new Date(instantOf(value, what)).toISOString(), what).toBe(new Date(at).toISOString());
}

// Given

Given(new RegExp(`^the clock reads ${instant}$`), (state: State, at: string) => {
	setClock(stateOf(state), at);
});

Given(
	new RegExp(
		`^a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude ${number}, Longitude ${number}, Altitude (?:${number}|\\(empty\\)) and Detail "(Compact|Complete)"$`,
	),
	(state: State, latitude: string, longitude: string, altitude: string | null | undefined, detail: string) => {
		const settings: Settings = { Resource: 'Forecast', Operation: 'Get', Detail: detail, Latitude: latitude, Longitude: longitude };
		// An unmatched group, (empty), arrives as null or undefined. Altitude is then not set.
		if (typeof altitude === 'string' && altitude !== '') {
			settings.Altitude = altitude;
		}
		addNode(stateOf(state), defaultNode, settings);
	},
);

Given(
	new RegExp(
		`^a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude ${number}, Longitude ${number}, no Altitude and Detail "(Compact|Complete)", and an empty store$`,
	),
	(state: State, latitude: string, longitude: string, detail: string) => {
		addNode(stateOf(state), defaultNode, {
			Resource: 'Forecast',
			Operation: 'Get',
			Detail: detail,
			Latitude: latitude,
			Longitude: longitude,
		});
	},
);

Given(
	new RegExp(
		`^a MET Norway Weather node with Resource "Nowcast", Operation "Get", Latitude ${number} and Longitude ${number}, and an empty store$`,
	),
	(state: State, latitude: string, longitude: string) => {
		addNode(stateOf(state), defaultNode, { Resource: 'Nowcast', Operation: 'Get', Latitude: latitude, Longitude: longitude });
	},
);

Given(
	/^a MET Norway Weather node with Resource "Weather Alert", Operation "Get Many", Language "(en|no)" and no filters, and an empty store$/,
	(state: State, language: string) => {
		addNode(stateOf(state), defaultNode, { Resource: 'Weather Alert', Operation: 'Get Many', Language: language });
	},
);

const scenario1Settings: Settings = {
	Resource: 'Forecast',
	Operation: 'Get',
	Detail: 'Compact',
	Latitude: '60.3913',
	Longitude: '5.3221',
	Altitude: '12',
};

Given('the Forecast node of scenario 1 with an empty store', (state: State) => {
	addNode(stateOf(state), defaultNode, { ...scenario1Settings });
});

Given("the node's workflow static data is empty", (state: State) => {
	currentNode(stateOf(state)).staticData = '{}';
});

Given(
	new RegExp(
		`^a workflow with two MET Norway Weather nodes, "([^"]+)" and "([^"]+)", both with Resource "Forecast", Operation "Get", Latitude ${number}, Longitude ${number}, Altitude ${number} and Detail "(Compact|Complete)"$`,
	),
	(state: State, first: string, second: string, latitude: string, longitude: string, altitude: string, detail: string) => {
		const roa25 = stateOf(state);
		for (const name of [first, second]) {
			addNode(roa25, name, {
				Resource: 'Forecast',
				Operation: 'Get',
				Detail: detail,
				Latitude: latitude,
				Longitude: longitude,
				Altitude: altitude,
			});
		}
	},
);

Given('both nodes have empty workflow static data', (state: State) => {
	const roa25 = stateOf(state);
	expect(roa25.nodes.size, 'number of nodes in the workflow').toBe(2);
	for (const node of roa25.nodes.values()) {
		node.staticData = '{}';
	}
});

async function runScenario1(roa25: Roa25, at: string, settings: Settings): Promise<void> {
	addNode(roa25, defaultNode, settings);
	setClock(roa25, at);
	await runNode(roa25, currentNode(roa25), recordedAnswer('lf-compact-bergen'));
	expect(roa25.failure, 'the node failed on the first run').toBeUndefined();
	roa25.before = structuredClone(await entriesOf(roa25, currentNode(roa25)));
}

Given(
	new RegExp(
		`^the node of scenario 1 ran at ${instant} with Latitude ${number}, Longitude ${number} and Altitude ${number}, and MET answered with lf-compact-bergen$`,
	),
	async (state: State, at: string, latitude: string, longitude: string, altitude: string) => {
		await runScenario1(stateOf(state), at, {
			...scenario1Settings,
			Latitude: latitude,
			Longitude: longitude,
			Altitude: altitude,
		});
	},
);

Given(new RegExp(`^the entry of scenario 1, stored at ${instant}$`), async (state: State, at: string) => {
	await runScenario1(stateOf(state), at, { ...scenario1Settings });
});

// When

When('the node runs once', (state: State) => {
	stateOf(state).pendingRun = true;
});

When('the same node runs again', (state: State) => {
	const roa25 = stateOf(state);
	currentNode(roa25);
	roa25.pendingRun = true;
});

When(
	new RegExp(`^the same node runs at ${instant} with Latitude ${number}, Longitude ${number} and Altitude ${number}$`),
	(state: State, at: string, latitude: string, longitude: string, altitude: string) => {
		const roa25 = stateOf(state);
		const node = currentNode(roa25);
		node.settings = { ...node.settings, Latitude: latitude, Longitude: longitude, Altitude: altitude };
		setClock(roa25, at);
		roa25.pendingRun = true;
	},
);

When(
	new RegExp(`^"([^"]+)" runs at ${instant} and MET answers with the recorded response ([a-z0-9-]+)$`),
	async (state: State, name: string, at: string, recording: string) => {
		const roa25 = stateOf(state);
		expect(roa25.nodes.has(name), `the workflow has a node named ${name}`).toBe(true);
		roa25.current = name;
		setClock(roa25, at);
		await runNode(roa25, currentNode(roa25), recordedAnswer(recording));
	},
);

When(
	/^MET answers with the recorded response ([a-z0-9-]+)$/,
	async (state: State, recording: string) => {
		await answerPendingRun(stateOf(state), recordedAnswer(recording));
	},
);

When(
	/^MET answers with the recorded response ([a-z0-9-]+) \(status 200\)$/,
	async (state: State, recording: string) => {
		const answer = recordedAnswer(recording);
		expect(answer.statusCode, `the recorded status of ${recording}`).toBe(200);
		await answerPendingRun(stateOf(state), answer);
	},
);

When(
	/^MET answers 200 with the body and headers of the recorded response ([a-z0-9-]+)$/,
	async (state: State, recording: string) => {
		const answer = recordedAnswer(recording);
		expect(answer.statusCode, `the recorded status of ${recording}`).toBe(200);
		await answerPendingRun(stateOf(state), answer);
	},
);

When(
	/^MET answers with the recorded response ([a-z0-9-]+), whose Date is "([^"]*)" and Expires "([^"]*)"$/,
	async (state: State, recording: string, date: string, expires: string) => {
		const answer = recordedAnswer(recording);
		expect(answer.headers.date, `the recorded Date of ${recording}`).toBe(date);
		expect(answer.headers.expires, `the recorded Expires of ${recording}`).toBe(expires);
		await answerPendingRun(stateOf(state), answer);
	},
);

When(
	new RegExp(
		`^MET answers 200 with the body of ([a-z0-9-]+\\.json), Last-Modified "([^"]*)", Expires ${headerValue} and Date ${headerValue}$`,
	),
	async (state: State, file: string, lastModified: string, expires: string, date: string) => {
		const answer = describedAnswer(file, {
			'last-modified': lastModified,
			expires: headerOf(expires),
			date: headerOf(date),
		});
		await answerPendingRun(stateOf(state), answer);
	},
);

When(
	/^MET answers 200 with the body of ([a-z0-9-]+\.json), Date "([^"]*)" and Expires "([^"]*)"$/,
	async (state: State, file: string, date: string, expires: string) => {
		await answerPendingRun(stateOf(state), describedAnswer(file, { date, expires }));
	},
);

When(
	/^MET answers with status (\d{3}), the body of ([a-z0-9-]+)\.json and the recorded headers of ([a-z0-9-]+)$/,
	async (state: State, status: string, bodyRecording: string, headerRecording: string) => {
		const meta = fixtureMeta(headerRecording);
		const answer = answerOf(Number(status), meta.response.headers, fixtureBytes(`${bodyRecording}.json`));
		await answerPendingRun(stateOf(state), answer);
	},
);

When(
	/^MET answers status (\d{3}), Content-Type "([^"]*)", body "([^"]*)"$/,
	async (state: State, status: string, contentType: string, text: string) => {
		await answerPendingRun(stateOf(state), plainTextAnswer(Number(status), contentType, text));
	},
);

When(
	/^MET answers status (\d{3}) with Content-Type "([^"]*)" and body "([^"]*)"$/,
	async (state: State, status: string, contentType: string, text: string) => {
		await answerPendingRun(stateOf(state), plainTextAnswer(Number(status), contentType, text));
	},
);

When(
	/^MET answers status (\d{3}), Content-Type "([^"]*)", the recorded headers of ([a-z0-9-]+) and only the first (\d+) bytes of ([a-z0-9-]+\.json)$/,
	async (state: State, status: string, contentType: string, headerRecording: string, length: string, file: string) => {
		const meta = fixtureMeta(headerRecording);
		const headers = { ...meta.response.headers, 'content-type': contentType };
		const answer = answerOf(Number(status), headers, fixtureBytes(file).subarray(0, Number(length)));
		await answerPendingRun(stateOf(state), answer);
	},
);

// Then

async function expectOnlyEntryFor(state: State, url: string): Promise<void> {
	const entry = await onlyEntry(stateOf(state));
	expect(entry.url, 'the normalised URL of the entry').toBe(url);
}

Then(
	/^the node's workflow static data holds exactly one entry, for the URL "([^"]+)"$/,
	async (state: State, url: string) => {
		await expectOnlyEntryFor(state, url);
	},
);

Then(
	/^the node's workflow static data still holds exactly one entry, for the URL "([^"]+)"$/,
	async (state: State, url: string) => {
		await expectOnlyEntryFor(state, url);
	},
);

Then(
	/^the node's workflow static data holds one entry, for the URL "([^"]+)"$/,
	async (state: State, url: string) => {
		await expectOnlyEntryFor(state, url);
	},
);

Then(
	/^the node's workflow static data holds no entry for "([^"]+)"$/,
	async (state: State, url: string) => {
		const entries = await entriesOf(stateOf(state), currentNode(stateOf(state)));
		const urls = entries.map((entry) => entry.url);
		expect(urls, 'the normalised URLs of the stored entries').not.toContain(url);
	},
);

Then(
	/^the entry holds a body with the same content as (?:test\/fixtures\/[a-z]+\/)?([a-z0-9-]+\.json)$/,
	async (state: State, file: string) => {
		const entry = await onlyEntry(stateOf(state));
		expect(entry.body, 'the stored body').toStrictEqual(parsedFixture(file));
	},
);

Then(/^the entry holds status (\d{3})$/, async (state: State, status: string) => {
	const entry = await onlyEntry(stateOf(state));
	expect(entry.status, 'the stored status').toBe(Number(status));
});

Then(
	/^the entry holds Last-Modified "([^"]*)" exactly as received$/,
	async (state: State, lastModified: string) => {
		const entry = await onlyEntry(stateOf(state));
		expect(entry.lastModified, 'the stored Last-Modified').toBe(lastModified);
	},
);

Then(new RegExp(`^the entry holds fetchedAt ${instant}$`), async (state: State, at: string) => {
	const entry = await onlyEntry(stateOf(state));
	expectInstant(entry.fetchedAt, at, 'fetchedAt');
});

async function expectRawTiming(state: State, expires: string, date: string): Promise<void> {
	const entry = await onlyEntry(stateOf(state));
	expect(entry.expires, 'the stored Expires').toBe(expires);
	expect(entry.date, 'the stored Date').toBe(date);
}

Then(
	/^the entry holds Expires "([^"]*)" and Date "([^"]*)" exactly as received$/,
	async (state: State, expires: string, date: string) => {
		await expectRawTiming(state, expires, date);
	},
);

Then(
	/^the entry holds Expires "([^"]*)" and Date "([^"]*)"$/,
	async (state: State, expires: string, date: string) => {
		await expectRawTiming(state, expires, date);
	},
);

Then(new RegExp(`^the entry holds the receipt time ${instant}$`), async (state: State, at: string) => {
	const entry = await onlyEntry(stateOf(state));
	expectInstant(entry.receivedAt, at, 'the receipt time');
});

Then('the entry holds no revalidatedAt time', async (state: State) => {
	const entry = await onlyEntry(stateOf(state));
	expect(entry.revalidatedAt ?? null, 'revalidatedAt').toBeNull();
});

Then(new RegExp(`^the entry holds the next allowed time ${instant}$`), async (state: State, at: string) => {
	const entry = await onlyEntry(stateOf(state));
	expectInstant(entry.nextAllowedAt, at, 'the next allowed time');
});

Then(
	/^the entry holds status (\d{3}) and Last-Modified "([^"]*)"$/,
	async (state: State, status: string, lastModified: string) => {
		const entry = await onlyEntry(stateOf(state));
		expect(entry.status, 'the stored status').toBe(Number(status));
		expect(entry.lastModified, 'the stored Last-Modified').toBe(lastModified);
	},
);

Then(
	new RegExp(`^the entry holds fetchedAt ${instant} and the receipt time ${instant}$`),
	async (state: State, fetchedAt: string, receivedAt: string) => {
		const entry = await onlyEntry(stateOf(state));
		expectInstant(entry.fetchedAt, fetchedAt, 'fetchedAt');
		expectInstant(entry.receivedAt, receivedAt, 'the receipt time');
	},
);

Then(
	new RegExp(`^the entry holds status (\\d{3}), Last-Modified "([^"]*)" and the next allowed time ${instant}$`),
	async (state: State, status: string, lastModified: string, at: string) => {
		const entry = await onlyEntry(stateOf(state));
		expect(entry.status, 'the stored status').toBe(Number(status));
		expect(entry.lastModified, 'the stored Last-Modified').toBe(lastModified);
		expectInstant(entry.nextAllowedAt, at, 'the next allowed time');
	},
);

Then('two requests were sent, one by each node', (state: State) => {
	const roa25 = stateOf(state);
	const names = [...roa25.nodes.keys()];
	expect(names.length, 'number of nodes in the workflow').toBe(2);
	expect(
		roa25.sent.map((request) => request.node),
		'the nodes that sent the requests, in order',
	).toStrictEqual(names);
});

Then(
	new RegExp(`^the static data of "([^"]+)" holds one entry with receipt time ${instant} and next allowed time ${instant}$`),
	async (state: State, name: string, receivedAt: string, nextAllowedAt: string) => {
		const roa25 = stateOf(state);
		const node = roa25.nodes.get(name);
		expect(node, `the workflow has a node named ${name}`).toBeDefined();
		const entry = await onlyEntry(roa25, node as WorkflowNode);
		expectInstant(entry.receivedAt, receivedAt, `the receipt time in the store of ${name}`);
		expectInstant(entry.nextAllowedAt, nextAllowedAt, `the next allowed time in the store of ${name}`);
	},
);

Then('the item fails', (state: State) => {
	const roa25 = stateOf(state);
	expect(roa25.ran, 'the node has not run').toBe(true);
	expect(roa25.failure, 'the node did not fail').toBeDefined();
});

Then(
	new RegExp(`^every field of the entry is as it was after scenario 1, including the next allowed time ${instant}$`),
	async (state: State, at: string) => {
		const roa25 = stateOf(state);
		expect(roa25.before, 'the entry of scenario 1 was not read').toBeDefined();
		const entries = await entriesOf(roa25, currentNode(roa25));
		expect(entries.length, 'number of entries in the store').toBe(1);
		expect(entries, 'the stored entries').toStrictEqual(roa25.before);
		expectInstant((entries[0] as StoredEntry).nextAllowedAt, at, 'the next allowed time');
	},
);
