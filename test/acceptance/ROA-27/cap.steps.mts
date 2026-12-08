// Step definitions for test/acceptance/ROA-27/cap.feature (R-AL-07 to R-AL-09, R-CA-10, R-CA-11,
// R-UI-01, R-ER-09 and R-ER-11). See README.md in this directory for what the tests rely on.
//
// The node is found as in ROA-11 and run with a fake execution context of its own here. The
// node's workflow static data is kept as JSON text between runs, as n8n saves it. Every request of
// a run gets the answer the scenario gives at that time. The clock is vitest's fake Date where a
// scenario sets it, and real otherwise. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { After, Given, Then, When, type DataTable } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const alertParameter = 'Alert ID or URL';
const unreadableMessage = 'MET Norway sent a response that could not be read';
const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';
const capFixture = 'test/fixtures/metalerts/ma-cap-first-alert.xml';
const capMeta = 'test/fixtures/metalerts/ma-cap-first-alert.meta.json';

// The info entries of the recorded CAP file, as scenario 4 gives them.
const scenario4Info = [
	{
		language: 'no',
		event: 'Kuling',
		severity: 'Moderate',
		certainty: 'Likely',
		onset: '2026-12-04T18:00:00+00:00',
		expires: '2026-12-04T22:00:00+00:00',
		headline: 'Kuling, C4, 04 desember 18:00 UTC til 04 desember 22:00 UTC.',
		areaDesc: ['C4'],
	},
	{
		language: 'en-GB',
		event: 'Gale',
		severity: 'Moderate',
		certainty: 'Likely',
		onset: '2026-12-04T18:00:00+00:00',
		expires: '2026-12-04T22:00:00+00:00',
		headline: 'Gale Force, C4, 04 December 18:00 UTC to 04 December 22:00 UTC.',
		areaDesc: ['C4'],
	},
];

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

type Item = { json: Record<string, unknown>; pairedItem?: unknown };

interface Run {
	// The options of each request sent in this run, in order.
	requests: Array<Record<string, unknown>>;
	items?: Item[];
	failure?: unknown;
	// Milliseconds on the real clock from the call of execute to the end of the run.
	elapsed: number;
}

interface Roa27 {
	output?: string;
	alert?: string;
	continueOnFail: boolean;
	answer?: Answer;
	// The node's workflow static data, as JSON text saved after the last run.
	staticData: string;
	globalData: string;
	// A run that a When step asked for and that runs when its result is first read.
	pending?: { alert: string; at?: string };
	runs: Run[];
	operationOptions?: Array<Record<string, unknown>>;
}

type State = { roa27?: Roa27 };

// A step text matched literally, as a regular expression without groups.
function exact(text: string): RegExp {
	return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`);
}

function stateOf(state: State): Roa27 {
	state.roa27 ??= { continueOnFail: false, staticData: '{}', globalData: '{}', runs: [] };
	return state.roa27;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

After(async () => {
	vi.useRealTimers();
});

// The clock

function setClock(at: string): void {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(at));
}

// Answers

/** The recorded CAP file with the status and lower-case headers of its .meta.json, gzip-compressed. */
function recordedCapAnswer(): Answer {
	const meta = JSON.parse(readFileSync(repoFile(capMeta), 'utf8')) as {
		response: { status: number; headers: Record<string, string> };
	};
	const headers: Record<string, string> = {};
	for (const [name, value] of Object.entries(meta.response.headers)) {
		headers[name.toLowerCase()] = value;
	}
	const plain = readFileSync(repoFile(capFixture));
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

/** A described answer: only content-type and content-length, the body as plain UTF-8 bytes. */
function describedAnswer(status: number, contentType: string, text: string): Answer {
	const body = Buffer.from(text, 'utf8');
	return { statusCode: status, headers: { 'content-type': contentType, 'content-length': String(body.length) }, body };
}

// Parameters of the node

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

	// An options parameter chooses the option with the given name. Any other gets the text.
	set(displayName: string, given: string): void {
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (property.type === 'options') {
			expect(Array.isArray(property.options), `parameter ${displayName} has no options`).toBe(true);
			const matches = (property.options as Array<Record<string, unknown>>).filter((option) => option.name === given);
			expect(matches.length, `options of ${displayName} named ${given}`).toBe(1);
			value = (matches[0] as Record<string, unknown>).value;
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

function nodeProperties(properties: unknown): NodeProperty[] {
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	return properties as NodeProperty[];
}

// Running the node

async function runNode(roa27: Roa27, alert: string): Promise<Run> {
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const parameters = new Parameters(nodeProperties(node.instance.description.properties));
	parameters.set('Resource', 'Weather Alert');
	parameters.set('Operation', 'Get');
	if (roa27.output !== undefined) {
		parameters.set('Output', roa27.output);
	}
	parameters.set(alertParameter, alert);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-27-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {
		node: JSON.parse(roa27.staticData) as Record<string, unknown>,
		global: JSON.parse(roa27.globalData) as Record<string, unknown>,
	};
	const answer = roa27.answer ?? recordedCapAnswer();
	const run: Run = { requests: [], elapsed: 0 };

	const send = async (options: unknown): Promise<unknown> => {
		run.requests.push(isObject(options) ? { ...options } : {});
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
			return parameters.get(name, rest);
		},
		getCredentials: async (type: string) => {
			if (type !== credential.name) {
				throw new NodeOperationError(inode, `Node does not have any credentials set for ${type}`);
			}
			return { [credential.contactField]: contact };
		},
		continueOnFail: () => roa27.continueOnFail,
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
			httpRequestWithAuthentication: async (_type: unknown, options: unknown) => send(options),
			returnJsonArray: (data: unknown) =>
				(Array.isArray(data) ? data : [data]).map((entry) =>
					entry !== null && typeof entry === 'object' && 'json' in entry ? entry : { json: entry },
				),
			constructExecutionMetaData: (data: unknown[], extra: { itemData: unknown }) =>
				data.map((entry) => ({ ...(entry as object), pairedItem: extra.itemData })),
		},
	};

	const start = performance.now();
	try {
		const output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		run.elapsed = performance.now() - start;
		expect(Array.isArray(output), 'execute gives a list of outputs').toBe(true);
		for (const branch of output as unknown[]) {
			expect(Array.isArray(branch), 'each output is a list of items').toBe(true);
		}
		run.items = (output as unknown[]).flatMap((branch) => branch as Item[]);
	} catch (failure) {
		run.elapsed = performance.now() - start;
		run.failure = failure;
	}
	roa27.staticData = JSON.stringify(staticData.node ?? {});
	roa27.globalData = JSON.stringify(staticData.global ?? {});
	roa27.runs.push(run);
	return run;
}

/** The last run, after running the one a When step asked for if it has not run yet. */
async function lastRun(state: State): Promise<Run> {
	const roa27 = stateOf(state);
	if (roa27.pending !== undefined) {
		const { alert, at } = roa27.pending;
		roa27.pending = undefined;
		if (at !== undefined) {
			setClock(at);
		}
		await runNode(roa27, alert);
	}
	const run = roa27.runs.at(-1);
	expect(run, 'the node has not run').toBeDefined();
	return run as Run;
}

function itemsOf(run: Run): Item[] {
	if (run.failure !== undefined) {
		const message = run.failure instanceof Error ? run.failure.message : String(run.failure);
		expect.fail(`execute threw: ${message}`);
	}
	return run.items as Item[];
}

async function onlyItem(state: State): Promise<Record<string, unknown>> {
	const items = itemsOf(await lastRun(state));
	expect(items.length, 'items').toBe(1);
	const json = (items[0] as Item).json;
	expect(isObject(json), 'the item has a json object').toBe(true);
	return json;
}

async function infoEntries(state: State): Promise<Array<Record<string, unknown>>> {
	const info = (await onlyItem(state)).info;
	expect(Array.isArray(info), 'info is a list').toBe(true);
	for (const entry of info as unknown[]) {
		expect(isObject(entry), 'each info entry is an object').toBe(true);
	}
	return info as Array<Record<string, unknown>>;
}

async function onlyInfoEntry(state: State): Promise<Record<string, unknown>> {
	const info = await infoEntries(state);
	expect(info.length, 'info entries').toBe(1);
	return info[0] as Record<string, unknown>;
}

// The URL of a request: url, else baseURL and url, with qs added.
function requestUrl(options: Record<string, unknown>): string {
	let url = String(options.url ?? '');
	if (typeof options.baseURL === 'string' && !/^https?:\/\//.test(url)) {
		url = options.baseURL.replace(/\/+$/, '') + '/' + url.replace(/^\/+/, '');
	}
	if (isObject(options.qs)) {
		const parts = Object.entries(options.qs)
			.filter(([, value]) => value !== undefined)
			.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
		if (parts.length > 0) {
			url += (url.includes('?') ? '&' : '?') + parts.join('&');
		}
	}
	return url;
}

function splitUrl(options: Record<string, unknown>): { base: string; query: string[] } {
	const url = requestUrl(options);
	const mark = url.indexOf('?');
	const base = mark === -1 ? url : url.slice(0, mark);
	const query = mark === -1 ? [] : url.slice(mark + 1).split('&').filter((part) => part !== '');
	return { base, query };
}

async function onlyRequest(state: State): Promise<Record<string, unknown>> {
	const run = await lastRun(state);
	expect(run.requests.length, 'requests sent').toBe(1);
	const options = run.requests[0] as Record<string, unknown>;
	expect(options.method === undefined || String(options.method).toUpperCase() === 'GET', 'method GET').toBe(true);
	return options;
}

async function expectQuery(state: State, query: string): Promise<void> {
	const options = await onlyRequest(state);
	expect([...splitUrl(options).query].sort(), 'query values').toStrictEqual(query.split('&').sort());
}

async function expectUnreadable(state: State): Promise<void> {
	const failure = (await lastRun(state)).failure;
	expect(failure, 'the node failed').toBeDefined();
	expect(failure instanceof NodeApiError, 'the failure is a NodeApiError').toBe(true);
	expect((failure as { failure?: { cause?: unknown } }).failure?.cause, 'failure cause').toBe('temporarily-unavailable');
	expect((failure as Error).message, 'message').toBe(unreadableMessage);
}

// Settings

Given('the Weather Alert resource with operation Get', (state: State) => {
	stateOf(state);
});

Given(/^the Weather Alert resource with operation Get and Output (Simplified|Raw)$/, (state: State, output: string) => {
	stateOf(state).output = output;
});

Given(/^the alert is given as "([^"]*)"$/, (state: State, alert: string) => {
	stateOf(state).alert = alert;
});

Given('Continue On Fail on', (state: State) => {
	stateOf(state).continueOnFail = true;
});

Given(new RegExp(`^the clock reads ${instant}$`), (state: State, at: string) => {
	stateOf(state);
	setClock(at);
});

// Answers

Given(
	exact('MET answers with the recorded response test/fixtures/metalerts/ma-cap-first-alert.xml (status 200, content type application/xml)'),
	(state: State) => {
		const answer = recordedCapAnswer();
		expect(answer.statusCode, 'recorded status').toBe(200);
		expect(answer.headers['content-type']?.startsWith('application/xml'), 'recorded content type').toBe(true);
		stateOf(state).answer = answer;
	},
);

Given(
	/^MET answers with the recorded response test\/fixtures\/metalerts\/ma-cap-first-alert\.xml and the headers of its \.meta\.json \(Expires "([^"]*)", Last-Modified "([^"]*)"\)$/,
	(state: State, expires: string, lastModified: string) => {
		const answer = recordedCapAnswer();
		expect(answer.headers.expires, 'recorded Expires').toBe(expires);
		expect(answer.headers['last-modified'], 'recorded Last-Modified').toBe(lastModified);
		stateOf(state).answer = answer;
	},
);

When(
	exact('MET answers that request with the recorded response test/fixtures/metalerts/ma-cap-first-alert.xml and the headers of its .meta.json'),
	(state: State) => {
		stateOf(state).answer = recordedCapAnswer();
	},
);

Given(
	exact('MET answers with status 200, content type application/xml and this body:'),
	(state: State, body: string) => {
		stateOf(state).answer = describedAnswer(200, 'application/xml', String(body));
	},
);

Given(
	/^MET answers with status 200, content type (application\/xml|application\/json) and the body (.+)$/,
	(state: State, contentType: string, body: string) => {
		stateOf(state).answer = describedAnswer(200, contentType, body);
	},
);

Given(
	/^MET answers at once with status 200, content type application\/xml and a body of (\S+) repeated ([0-9]+) times, ([0-9]+) bytes in all$/,
	(state: State, text: string, times: string, size: string) => {
		const answer = describedAnswer(200, 'application/xml', text.repeat(Number(times)));
		expect(answer.body.length, 'bytes in the body').toBe(Number(size));
		stateOf(state).answer = answer;
	},
);

// Runs

When('the node runs for one input item', async (state: State) => {
	const roa27 = stateOf(state);
	expect(roa27.alert, 'the alert is given').toBeDefined();
	await runNode(roa27, roa27.alert as string);
});

Given('the node has run once and its static data was kept', async (state: State) => {
	const roa27 = stateOf(state);
	const run = await runNode(roa27, roa27.alert as string);
	expect(run.requests.length, 'requests of the first run').toBe(1);
	itemsOf(run);
});

Given('the node has run once, failed with the unreadable answer, and its static data was kept', async (state: State) => {
	const roa27 = stateOf(state);
	await runNode(roa27, roa27.alert as string);
	await expectUnreadable(state);
	expect(roa27.runs.at(-1)?.requests.length, 'requests of the first run').toBe(1);
});

Given(
	/^the node has stored the CAP file of "([^"]*)" as in scenario 7$/,
	async (state: State, alert: string) => {
		const roa27 = stateOf(state);
		roa27.output = 'Simplified';
		roa27.alert = alert;
		setClock('2026-12-03T21:51:00Z');
		roa27.answer = recordedCapAnswer();
		const run = await runNode(roa27, alert);
		expect(run.requests.length, 'requests of the first run').toBe(1);
		itemsOf(run);
	},
);

When(
	new RegExp(`^the clock reads ${instant} and the node runs again in a new execution for the same alert$`),
	(state: State, at: string) => {
		const roa27 = stateOf(state);
		roa27.pending = { alert: roa27.alert as string, at };
	},
);

When(
	new RegExp(`^the clock reads ${instant} and the node runs in a new execution with the alert given as "([^"]*)"$`),
	(state: State, at: string, alert: string) => {
		stateOf(state).pending = { alert, at };
	},
);

When(/^the node runs in a new execution with the alert given as "([^"]*)"$/, (state: State, alert: string) => {
	stateOf(state).pending = { alert };
});

// Requests

Then(/^it sends one GET request to "([^"]*)"$/, async (state: State, url: string) => {
	const options = await onlyRequest(state);
	expect(splitUrl(options).base, 'request URL without its query').toBe(url);
});

Then(/^the query holds exactly (\S+)$/, async (state: State, query: string) => {
	await expectQuery(state, query);
});

Then(/^it sends one GET request whose query holds exactly (\S+)$/, async (state: State, query: string) => {
	await expectQuery(state, query);
});

Then(/^exactly one request is sent, whose query holds exactly (\S+)$/, async (state: State, query: string) => {
	await expectQuery(state, query);
});

Then('no request is sent', async (state: State) => {
	expect((await lastRun(state)).requests.length, 'requests sent').toBe(0);
});

Then('exactly one request is sent', async (state: State) => {
	expect((await lastRun(state)).requests.length, 'requests sent').toBe(1);
});

// Failures

Then('the item fails with an input error', async (state: State) => {
	const failure = (await lastRun(state)).failure;
	expect(failure, 'the node failed').toBeDefined();
	expect(failure instanceof NodeOperationError, 'the failure is a NodeOperationError').toBe(true);
	expect(failure instanceof NodeApiError, 'the failure is not a NodeApiError').toBe(false);
});

Then('the item fails with an API error', async (state: State) => {
	const failure = (await lastRun(state)).failure;
	expect(failure, 'the node failed').toBeDefined();
	expect(failure instanceof NodeApiError, 'the failure is a NodeApiError').toBe(true);
});

Then(/^the failure cause is "([^"]*)"$/, async (state: State, cause: string) => {
	const failure = (await lastRun(state)).failure as { failure?: { cause?: unknown } } | undefined;
	expect(failure, 'the node failed').toBeDefined();
	expect(failure?.failure?.cause, 'failure cause').toBe(cause);
});

Then(/^the message is "([^"]*)"$/, async (state: State, message: string) => {
	const failure = (await lastRun(state)).failure;
	expect(failure, 'the node failed').toBeDefined();
	expect((failure as Error).message, 'message').toBe(message);
});

Then('the item fails with the unreadable answer', async (state: State) => {
	await expectUnreadable(state);
});

Then('the run ends within one second of its start', async (state: State) => {
	expect((await lastRun(state)).elapsed, 'milliseconds from the call of the node to the end of its run').toBeLessThan(1000);
});

Then(
	/^the node outputs exactly one item, (\{.*\}), paired with input item ([0-9]+)$/,
	async (state: State, json: string, index: string) => {
		const items = itemsOf(await lastRun(state));
		expect(items.length, 'items').toBe(1);
		const item = items[0] as Item;
		expect(item.json, 'the item').toStrictEqual(JSON.parse(json));
		const n = Number(index);
		const paired = item.pairedItem;
		const ok =
			paired === n ||
			(isObject(paired) && paired.item === n) ||
			(Array.isArray(paired) && paired.length === 1 && isObject(paired[0]) && paired[0].item === n);
		expect(ok, `pairedItem ${JSON.stringify(paired)} points to input item ${n}`).toBe(true);
	},
);

// Items

Then(/^it outputs ([0-9]+) items?$/, async (state: State, count: string) => {
	expect(itemsOf(await lastRun(state)).length, 'items').toBe(Number(count));
});

Then(
	"the item's fields are exactly identifier, sent, status, msgType, info, xml and source",
	async (state: State) => {
		const json = await onlyItem(state);
		expect(Object.keys(json).sort(), 'fields of the item').toStrictEqual(
			['identifier', 'sent', 'status', 'msgType', 'info', 'xml', 'source'].sort(),
		);
	},
);

Then(
	/^the item holds identifier "([^"]*)", sent "([^"]*)", status "([^"]*)" and msgType "([^"]*)"$/,
	async (state: State, identifier: string, sent: string, status: string, msgType: string) => {
		const json = await onlyItem(state);
		expect(json.identifier, 'identifier').toBe(identifier);
		expect(json.sent, 'sent').toBe(sent);
		expect(json.status, 'status').toBe(status);
		expect(json.msgType, 'msgType').toBe(msgType);
	},
);

Then(/^the item holds msgType "([^"]*)"$/, async (state: State, msgType: string) => {
	expect((await onlyItem(state)).msgType, 'msgType').toBe(msgType);
});

Then(/^info is a list of ([0-9]+) entries, in this order:$/, async (state: State, count: string, table: DataTable) => {
	const info = await infoEntries(state);
	const rows = table.hashes() as Array<Record<string, string>>;
	expect(rows.length, 'rows of the table').toBe(Number(count));
	expect(info.length, 'info entries').toBe(Number(count));
	rows.forEach((row, index) => {
		const entry = info[index] as Record<string, unknown>;
		for (const [field, text] of Object.entries(row)) {
			const expected = field === 'areaDesc' ? (JSON.parse(text) as unknown) : text;
			expect(entry[field], `info entry ${index + 1}, ${field}`).toStrictEqual(expected);
		}
	});
});

Then(
	'each info entry holds exactly the fields language, event, severity, certainty, onset, expires, headline and areaDesc',
	async (state: State) => {
		const info = await infoEntries(state);
		expect(info.length, 'info entries').toBeGreaterThan(0);
		info.forEach((entry, index) => {
			expect(Object.keys(entry).sort(), `fields of info entry ${index + 1}`).toStrictEqual(
				['language', 'event', 'severity', 'certainty', 'onset', 'expires', 'headline', 'areaDesc'].sort(),
			);
		});
	},
);

Then('xml is the whole recorded body as a string, byte for byte', async (state: State) => {
	const xml = (await onlyItem(state)).xml;
	expect(typeof xml, 'xml is a string').toBe('string');
	expect(Buffer.from(xml as string, 'utf8').equals(readFileSync(repoFile(capFixture))), 'xml equals the recorded body').toBe(true);
});

Then(
	/^info is a list of 1 entry holding language "([^"]*)", event "([^"]*)", severity "([^"]*)", certainty "([^"]*)", expires "([^"]*)" and areaDesc (\[.*\])$/,
	async (
		state: State,
		language: string,
		event: string,
		severity: string,
		certainty: string,
		expires: string,
		areaDesc: string,
	) => {
		const entry = await onlyInfoEntry(state);
		expect(entry.language, 'language').toBe(language);
		expect(entry.event, 'event').toBe(event);
		expect(entry.severity, 'severity').toBe(severity);
		expect(entry.certainty, 'certainty').toBe(certainty);
		expect(entry.expires, 'expires').toBe(expires);
		expect(entry.areaDesc, 'areaDesc').toStrictEqual(JSON.parse(areaDesc));
	},
);

Then('that entry has no field named onset or headline', async (state: State) => {
	const entry = await onlyInfoEntry(state);
	expect(has(entry, 'onset'), 'the entry has a field onset').toBe(false);
	expect(has(entry, 'headline'), 'the entry has a field headline').toBe(false);
});

Then(/^the info entry holds (event|headline) "(.*)"$/, async (state: State, field: string, text: string) => {
	expect((await onlyInfoEntry(state))[field], field).toBe(text);
});

Then(/^the info entry holds areaDesc with one text: (.+)$/, async (state: State, text: string) => {
	expect((await onlyInfoEntry(state)).areaDesc, 'areaDesc').toStrictEqual([text]);
});

Then(
	/^it outputs 1 item with identifier "([^"]*)" and two info entries, as in scenario 4$/,
	async (state: State, identifier: string) => {
		const json = await onlyItem(state);
		expect(json.identifier, 'identifier').toBe(identifier);
		expect(json.info, 'info').toStrictEqual(scenario4Info);
	},
);

Then(/^it outputs 1 item with identifier "([^"]*)"$/, async (state: State, identifier: string) => {
	expect((await onlyItem(state)).identifier, 'identifier').toBe(identifier);
});

// The Operation parameter

Given(/^a MET Norway Weather node with Resource "([^"]*)"$/, async (state: State, resource: string) => {
	const roa27 = stateOf(state);
	const node = await loadWeatherNode();
	const parameters = new Parameters(nodeProperties(node.instance.description.properties));
	parameters.set('Resource', resource);
	const { property } = parameters.find('Operation');
	expect(Array.isArray(property.options), 'Operation has options').toBe(true);
	roa27.operationOptions = property.options as Array<Record<string, unknown>>;
});

When('the options of its Operation parameter are read', (state: State) => {
	expect(stateOf(state).operationOptions, 'the Operation parameter was found').toBeDefined();
});

Then(
	/^it offers the option "([^"]*)" with value "([^"]*)" and action "([^"]*)"$/,
	(state: State, name: string, value: string, action: string) => {
		const options = (stateOf(state).operationOptions ?? []).filter((option) => option.name === name);
		expect(options.length, `options named ${name}`).toBe(1);
		expect(options[0]?.value, 'value').toBe(value);
		expect(options[0]?.action, 'action').toBe(action);
	},
);
