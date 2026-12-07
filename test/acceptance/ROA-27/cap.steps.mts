// Step definitions for test/acceptance/ROA-27/cap.feature (R-AL-07, R-AL-08, R-AL-09, R-CA-10).
// See README.md in this directory. Every step of the feature is defined here, so a definition of
// the same text in a shared directory does not run for these scenarios. Nothing here reaches the
// network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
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
const capFixture = 'test/fixtures/metalerts/ma-cap-first-alert.xml';
const firstAlertId = '2.49.0.1.578.0.261203220000.0847_1_0';
const alertParameter = 'Alert ID or URL';

const infoFields = ['language', 'event', 'severity', 'certainty', 'onset', 'expires', 'headline', 'areaDesc'];

// The info entries of the recorded file, as scenario 4 gives them.
const recordedInfo = [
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

interface Request {
	method: string | undefined;
	url: string;
}

interface RunResult {
	sent: Request[];
	items?: Item[];
	failure?: unknown;
}

interface Roa27 {
	output?: string;
	alert?: string;
	answer?: Answer;
	/** The node's static data and the workflow's, as JSON text kept between executions. */
	nodeStatic: string;
	globalStatic: string;
	fakeClock: boolean;
	result?: RunResult;
}

interface State {
	roa27?: Roa27;
}

function roa27Of(state: State): Roa27 {
	state.roa27 ??= { nodeStatic: '{}', globalStatic: '{}', fakeClock: false };
	return state.roa27;
}

function resultOf(state: State): RunResult {
	const result = roa27Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The clock

function setClock(roa27: Roa27, at: string): void {
	if (!vi.isFakeTimers()) {
		vi.useFakeTimers({ toFake: ['Date'] });
	}
	roa27.fakeClock = true;
	vi.setSystemTime(new Date(at));
}

After(async (state: State) => {
	if (state.roa27?.fakeClock === true) {
		vi.useRealTimers();
		state.roa27.fakeClock = false;
	}
});

// Answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

function metaOf(file: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(file.replace(/\.xml$/, '.meta.json')), 'utf8')) as FixtureMeta;
}

/**
 * The recorded answer: the status and headers of the .meta.json, the body gzip-compressed as the
 * recorded content-encoding says, and content-length set to the compressed size.
 */
function recordedAnswer(file: string): Answer {
	const meta = metaOf(file);
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

/** A described answer: the status, content-type, content-length and the text as plain UTF-8. */
function describedAnswer(statusCode: number, contentType: string, text: string): Answer {
	const body = Buffer.from(text, 'utf8');
	return {
		statusCode,
		headers: { 'content-type': contentType, 'content-length': String(body.length) },
		body,
	};
}

// Requests

/** The URL of a request: url, joined with baseURL when relative, then qs. */
function requestUrl(options: Record<string, unknown>): string {
	let url = typeof options.url === 'string' ? options.url : '';
	const base = options.baseURL;
	if (typeof base === 'string' && base !== '' && !/^[a-z]+:\/\//i.test(url)) {
		url = `${base.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
	}
	const qs = options.qs;
	if (qs !== null && typeof qs === 'object') {
		const extra = Object.entries(qs as Record<string, unknown>)
			.filter(([, value]) => value !== undefined)
			.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
		if (extra.length > 0) {
			url += (url.includes('?') ? '&' : '?') + extra.join('&');
		}
	}
	return url;
}

/** The path of a URL and its query as decoded name=value texts, sorted, so order does not count. */
function splitUrl(url: string): { path: string; query: string[] } {
	const at = url.indexOf('?');
	const path = at < 0 ? url : url.slice(0, at);
	const query = at < 0 ? '' : url.slice(at + 1);
	const pairs =
		query === ''
			? []
			: query.split('&').map((pair) => {
					const equals = pair.indexOf('=');
					const name = equals < 0 ? pair : pair.slice(0, equals);
					const value = equals < 0 ? '' : pair.slice(equals + 1);
					return `${decodeURIComponent(name)}=${decodeURIComponent(value)}`;
				});
	return { path, query: pairs.sort() };
}

/** The one request of the run, sent with method GET (or no method, which is GET). */
function oneGetRequest(result: RunResult): Request {
	expect(result.sent.length, 'requests sent').toBe(1);
	const request = result.sent[0] as Request;
	expect(request.method === undefined || request.method.toUpperCase() === 'GET', 'the method is GET').toBe(true);
	return request;
}

// Parameters of the node

// The parameter values of the input item, keyed by parameter name, as n8n holds them in the node.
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

	// The one shown top-level parameter with this display name.
	find(displayName: string): NodeProperty {
		const found = this.properties.filter(
			(property) => property.displayName === displayName && this.isShown(property),
		);
		expect(found.length, `parameters named ${displayName} shown for the values set so far`).toBe(1);
		return found[0] as NodeProperty;
	}

	// Resource, Operation and Output choose the option with that name. The alert is given as text.
	setOption(displayName: string, optionName: string): void {
		const property = this.find(displayName);
		expect(property.type, `the type of ${displayName}`).toBe('options');
		const options = (Array.isArray(property.options) ? property.options : []) as Array<Record<string, unknown>>;
		const matches = options.filter((option) => option.name === optionName);
		expect(matches.length, `options of ${displayName} named ${optionName}`).toBe(1);
		this.values[String(property.name)] = (matches[0] as Record<string, unknown>).value;
	}

	setText(displayName: string, text: string): void {
		const property = this.find(displayName);
		expect(property.type, `the type of ${displayName}`).toBe('string');
		this.values[String(property.name)] = text;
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

/**
 * Runs execute once, as a new execution, for Weather Alert Get with the alert given, and Output
 * Simplified when set. Every request gets the answer given, or the recorded answer of
 * ma-cap-first-alert when none is given. The static data of the run is a fresh JSON.parse of the
 * text kept from the run before, and is kept again with JSON.stringify after the run.
 */
async function runNode(roa27: Roa27): Promise<RunResult> {
	expect(roa27.alert, 'the alert is given').toBeDefined();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const parameters = new ItemParameters(properties as NodeProperty[]);
	parameters.setOption('Resource', 'Weather Alert');
	parameters.setOption('Operation', 'Get');
	if (roa27.output !== undefined) {
		parameters.setOption('Output', roa27.output);
	}
	parameters.setText(alertParameter, roa27.alert as string);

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
		node: JSON.parse(roa27.nodeStatic) as Record<string, unknown>,
		global: JSON.parse(roa27.globalStatic) as Record<string, unknown>,
	};
	const result: RunResult = { sent: [] };
	const answer = roa27.answer ?? recordedAnswer(capFixture);

	const send = async (options: unknown): Promise<unknown> => {
		const given = (options ?? {}) as Record<string, unknown>;
		result.sent.push({
			method: typeof given.method === 'string' ? given.method : undefined,
			url: requestUrl(given),
		});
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
		const output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		expect(Array.isArray(output), 'execute gives a list of outputs').toBe(true);
		result.items = (output as unknown[]).flatMap((branch) => (Array.isArray(branch) ? (branch as Item[]) : []));
	} catch (failure) {
		result.failure = failure;
	}
	roa27.nodeStatic = JSON.stringify(staticData.node ?? {});
	roa27.globalStatic = JSON.stringify(staticData.global ?? {});
	return result;
}

// Reading the result

function failureText(failure: unknown): string {
	if (failure instanceof Error) {
		return `${failure.constructor.name} with the message ${JSON.stringify(failure.message)}`;
	}
	return String(failure);
}

/** The items of a run that resolved. Fails when execute threw. */
function outputItems(result: RunResult): Item[] {
	if (result.failure !== undefined) {
		expect.fail(`execute threw ${failureText(result.failure)}`);
	}
	expect(result.items, 'the node has not run').toBeDefined();
	return result.items as Item[];
}

/** The json of the one output item. */
function theItem(state: State): Record<string, unknown> {
	const items = outputItems(resultOf(state));
	expect(items.length, 'output items').toBe(1);
	return (items[0] as Item).json;
}

/** The info list of the one output item. */
function infoOf(state: State): Array<Record<string, unknown>> {
	const info = theItem(state).info;
	expect(Array.isArray(info), 'info is a list').toBe(true);
	return info as Array<Record<string, unknown>>;
}

/** The one info entry of the one output item. */
function theInfoEntry(state: State): Record<string, unknown> {
	const info = infoOf(state);
	expect(info.length, 'info entries').toBe(1);
	const entry = info[0];
	expect(isObject(entry), 'the info entry is an object').toBe(true);
	return entry as Record<string, unknown>;
}

/** Runs the first stored run of scenario 7, which must not fail and must send one request. */
async function storeFirstAlert(roa27: Roa27): Promise<void> {
	roa27.output = 'Simplified';
	roa27.alert = firstAlertId;
	setClock(roa27, '2026-12-03T21:51:00Z');
	roa27.answer = recordedAnswer(capFixture);
	const first = await runNode(roa27);
	outputItems(first);
	expect(first.sent.length, 'requests of the first run').toBe(1);
}

// Setup

Given(/^the Weather Alert resource with operation Get$/, (state: State) => {
	roa27Of(state).output = undefined;
});

Given(/^the Weather Alert resource with operation Get and Output Simplified$/, (state: State) => {
	roa27Of(state).output = 'Simplified';
});

Given(/^the alert is given as "([^"]*)"$/, (state: State, alert: string) => {
	roa27Of(state).alert = alert;
});

Given(
	/^MET answers with the recorded response (test\/fixtures\/metalerts\/ma-cap-first-alert\.xml) \(status 200, content type application\/xml\)$/,
	(state: State, file: string) => {
		const answer = recordedAnswer(file);
		expect(answer.statusCode, 'the recorded status').toBe(200);
		expect(answer.headers['content-type']?.startsWith('application/xml'), 'the recorded content-type').toBe(true);
		roa27Of(state).answer = answer;
	},
);

Given(
	/^MET answers with status (\d+), content type (\S+) and this body:$/,
	(state: State, status: string, contentType: string, body: unknown) => {
		roa27Of(state).answer = describedAnswer(Number(status), contentType, String(body));
	},
);

Given(/^the clock reads (\S+)$/, (state: State, at: string) => {
	setClock(roa27Of(state), at);
});

Given(
	/^MET answers with the recorded response (test\/fixtures\/metalerts\/ma-cap-first-alert\.xml) and the headers of its \.meta\.json \(Expires "([^"]+)", Last-Modified "([^"]+)"\)$/,
	(state: State, file: string, expires: string, lastModified: string) => {
		const answer = recordedAnswer(file);
		expect(answer.headers.expires, 'the recorded Expires').toBe(expires);
		expect(answer.headers['last-modified'], 'the recorded Last-Modified').toBe(lastModified);
		roa27Of(state).answer = answer;
	},
);

Given(/^the node has run once and its static data was kept$/, async (state: State) => {
	const roa27 = roa27Of(state);
	const first = await runNode(roa27);
	outputItems(first);
	expect(first.sent.length, 'requests of the first run').toBe(1);
});

Given(/^the node has stored the CAP file of "([^"]+)" as in scenario 7$/, async (state: State, id: string) => {
	expect(id, 'the stored alert').toBe(firstAlertId);
	await storeFirstAlert(roa27Of(state));
});

// Running

When(/^the node runs for one input item$/, async (state: State) => {
	const roa27 = roa27Of(state);
	roa27.result = await runNode(roa27);
});

When(
	/^the clock reads (\S+) and the node runs again in a new execution for the same alert$/,
	async (state: State, at: string) => {
		const roa27 = roa27Of(state);
		setClock(roa27, at);
		roa27.result = await runNode(roa27);
	},
);

When(
	/^the clock reads (\S+) and the node runs in a new execution with the alert given as "([^"]+)"$/,
	async (state: State, at: string, alert: string) => {
		const roa27 = roa27Of(state);
		setClock(roa27, at);
		roa27.alert = alert;
		roa27.result = await runNode(roa27);
	},
);

When(/^the node runs in a new execution with the alert given as "([^"]+)"$/, async (state: State, alert: string) => {
	const roa27 = roa27Of(state);
	roa27.alert = alert;
	roa27.result = await runNode(roa27);
});

// Requests

Then(/^it sends one GET request to "([^"]+)"$/, (state: State, url: string) => {
	const request = oneGetRequest(resultOf(state));
	expect(splitUrl(request.url).path, 'the request path').toBe(url);
});

Then(/^the query holds exactly (\S+)$/, (state: State, pair: string) => {
	const request = oneGetRequest(resultOf(state));
	expect(splitUrl(request.url).query, 'the query').toStrictEqual([pair]);
});

Then(/^it sends one GET request whose query holds exactly (\S+)$/, (state: State, pair: string) => {
	const request = oneGetRequest(resultOf(state));
	expect(splitUrl(request.url).query, 'the query').toStrictEqual([pair]);
});

Then(/^no request is sent$/, (state: State) => {
	expect(
		resultOf(state).sent.map((request) => request.url),
		'requests sent',
	).toStrictEqual([]);
});

// Outcome

Then(/^the item fails with an input error$/, (state: State) => {
	const failure = resultOf(state).failure;
	expect(failure, 'the node did not fail').toBeDefined();
	expect(failure, `the error is not an input error: ${failureText(failure)}`).toBeInstanceOf(NodeOperationError);
	expect(failure, 'the error is an API error').not.toBeInstanceOf(NodeApiError);
});

Then(/^it outputs (\d+) items?$/, (state: State, count: string) => {
	expect(outputItems(resultOf(state)).length, 'output items').toBe(Number(count));
});

Then(/^the item's fields are exactly (.+)$/, (state: State, list: string) => {
	const fields = list.split(/, | and /).sort();
	expect(Object.keys(theItem(state)).sort(), 'the fields of the item').toStrictEqual(fields);
});

Then(
	/^the item holds identifier "([^"]*)", sent "([^"]*)", status "([^"]*)" and msgType "([^"]*)"$/,
	(state: State, identifier: string, sent: string, status: string, msgType: string) => {
		const item = theItem(state);
		expect(item.identifier, 'identifier').toBe(identifier);
		expect(item.sent, 'sent').toBe(sent);
		expect(item.status, 'status').toBe(status);
		expect(item.msgType, 'msgType').toBe(msgType);
	},
);

Then(/^info is a list of (\d+) entries, in this order:$/, (state: State, count: string, table: DataTable) => {
	const rows = table.hashes().map((row) => {
		const entry: Record<string, unknown> = { ...row };
		entry.areaDesc = JSON.parse(String(row.areaDesc));
		return entry;
	});
	expect(rows.length, 'rows of the table').toBe(Number(count));
	const info = infoOf(state);
	expect(info.length, 'info entries').toBe(Number(count));
	rows.forEach((row, index) => {
		for (const [field, value] of Object.entries(row)) {
			expect((info[index] as Record<string, unknown>)[field], `info entry ${index + 1}: ${field}`).toStrictEqual(
				value,
			);
		}
	});
});

Then(/^each info entry holds exactly the fields (.+)$/, (state: State, list: string) => {
	const fields = list.split(/, | and /).sort();
	expect(fields, 'the fields named').toStrictEqual([...infoFields].sort());
	const info = infoOf(state);
	expect(info.length, 'info entries').toBeGreaterThan(0);
	info.forEach((entry, index) => {
		expect(Object.keys(entry).sort(), `the fields of info entry ${index + 1}`).toStrictEqual(fields);
	});
});

Then(/^xml is the whole recorded body as a string, byte for byte$/, (state: State) => {
	const xml = theItem(state).xml;
	expect(typeof xml, 'xml is a string').toBe('string');
	const recorded = readFileSync(repoFile(capFixture));
	expect(xml, 'xml').toBe(recorded.toString('utf8'));
	expect(Buffer.from(xml as string, 'utf8').equals(recorded), 'xml in UTF-8 is the recorded bytes').toBe(true);
});

Then(
	/^info is a list of 1 entry holding language "([^"]*)", event "([^"]*)", severity "([^"]*)", certainty "([^"]*)", expires "([^"]*)" and areaDesc (\[.*\])$/,
	(
		state: State,
		language: string,
		event: string,
		severity: string,
		certainty: string,
		expires: string,
		areaDesc: string,
	) => {
		const entry = theInfoEntry(state);
		expect(entry.language, 'language').toBe(language);
		expect(entry.event, 'event').toBe(event);
		expect(entry.severity, 'severity').toBe(severity);
		expect(entry.certainty, 'certainty').toBe(certainty);
		expect(entry.expires, 'expires').toBe(expires);
		expect(entry.areaDesc, 'areaDesc').toStrictEqual(JSON.parse(areaDesc));
	},
);

Then(/^that entry has no field named onset or headline$/, (state: State) => {
	const entry = theInfoEntry(state);
	expect(has(entry, 'onset'), 'the entry has a field onset').toBe(false);
	expect(has(entry, 'headline'), 'the entry has a field headline').toBe(false);
});

Then(/^the item holds msgType "([^"]*)"$/, (state: State, msgType: string) => {
	expect(theItem(state).msgType, 'msgType').toBe(msgType);
});

Then(/^the info entry holds (event|headline) "(.*)"$/, (state: State, field: string, value: string) => {
	expect(theInfoEntry(state)[field], field).toBe(value);
});

Then(/^the info entry holds areaDesc with one text: (.+)$/, (state: State, text: string) => {
	expect(theInfoEntry(state).areaDesc, 'areaDesc').toStrictEqual([text]);
});

Then(
	/^it outputs 1 item with identifier "([^"]+)" and two info entries, as in scenario 4$/,
	(state: State, identifier: string) => {
		const item = theItem(state);
		expect(item.identifier, 'identifier').toBe(identifier);
		expect(item.info, 'info').toStrictEqual(recordedInfo);
	},
);

Then(/^it outputs 1 item with identifier "([^"]+)"$/, (state: State, identifier: string) => {
	expect(theItem(state).identifier, 'identifier').toBe(identifier);
});
