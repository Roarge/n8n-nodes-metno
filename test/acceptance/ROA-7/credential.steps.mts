// Step definitions for test/acceptance/ROA-7/credential.feature (R-ID-01, R-ID-02, R-ID-07,
// R-ID-08, R-ID-09). See README.md in this directory for what the tests rely on.
//
// The credential type is found the way n8n finds it: from the n8n.credentials list of
// package.json, as the class named like its file. The credential test is run as n8n runs a
// declarative credential test: the request of the credential's test property goes through the
// credential's authenticate function and then to a fake HTTP helper, which records every call
// and answers as the scenario says. The check before a node request calls getContact with a fake
// execution context. Nothing reaches the network.

import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';

const credentialDisplayName = 'MET Norway Weather API';

// The module of getContact. It is loaded inside the step, so a missing implementation fails
// these scenarios only, and this file, which every feature run loads, still loads.
const contactModule = '../../../nodes/MetNorwayWeather/credential.ts';

const node: INode = {
	id: 'roa-7-test-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

interface CredentialProperty {
	displayName?: unknown;
	name?: unknown;
	type?: unknown;
	required?: unknown;
	default?: unknown;
	typeOptions?: { password?: unknown };
}

interface CredentialTestRule {
	type?: unknown;
	properties?: { key?: unknown; value?: unknown; message?: unknown };
}

interface CredentialType {
	name?: unknown;
	displayName?: unknown;
	properties?: CredentialProperty[];
	authenticate?: unknown;
	test?: unknown;
}

type Authenticate = (
	credentials: Record<string, unknown>,
	requestOptions: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

interface Answer {
	status: number;
	headers: Record<string, string>;
	body: unknown;
}

interface Roa7 {
	types?: CredentialType[];
	credential?: CredentialType;
	selected?: boolean;
	contact?: string;
	answer?: Answer;
	sent: Record<string, unknown>[];
	attempted: boolean;
	thrown?: unknown;
	testResult?: 'OK' | 'Error';
	testError?: unknown;
}

interface Roa7State {
	roa7?: Roa7;
	// The state of test/acceptance/ROA-8, read by the shared step "exactly one request is sent".
	roa8?: { sent?: unknown[] };
}

function stateOf(state: Roa7State): Roa7 {
	if (state.roa7 === undefined) {
		state.roa7 = { sent: [], attempted: false };
	}
	return state.roa7;
}

function repoFile(relative: string): string {
	return fileURLToPath(new URL(`../../../${relative}`, import.meta.url));
}

function readJson(relative: string): unknown {
	return JSON.parse(readFileSync(repoFile(relative), 'utf8')) as unknown;
}

function packageVersion(): string {
	const manifest = readJson('package.json') as { version?: unknown };
	expect(typeof manifest.version, 'package.json has no version').toBe('string');
	return manifest.version as string;
}

// Every credential type the package provides: each entry of n8n.credentials in package.json,
// dist/credentials/<Name>.credentials.js, is loaded from credentials/<Name>.credentials.ts as the
// exported class <Name>, as n8n loads it from the build.
async function providedTypes(): Promise<CredentialType[]> {
	const manifest = readJson('package.json') as { n8n?: { credentials?: unknown } };
	const listed = manifest.n8n?.credentials;
	expect(Array.isArray(listed), 'package.json has no n8n.credentials list').toBe(true);
	const types: CredentialType[] = [];
	for (const entry of listed as unknown[]) {
		const match = /^dist\/credentials\/([A-Za-z0-9_]+)\.credentials\.js$/.exec(String(entry));
		expect(match, `n8n.credentials lists ${String(entry)}, not dist/credentials/<Name>.credentials.js`).not.toBeNull();
		const className = (match as RegExpExecArray)[1] as string;
		const source = pathToFileURL(repoFile(`credentials/${className}.credentials.ts`)).href;
		const loaded = (await import(/* @vite-ignore */ source)) as Record<string, unknown>;
		const Type = loaded[className];
		expect(typeof Type, `credentials/${className}.credentials.ts exports no class ${className}`).toBe('function');
		types.push(new (Type as new () => CredentialType)());
	}
	return types;
}

async function credentialOf(roa7: Roa7): Promise<CredentialType> {
	if (roa7.credential === undefined) {
		roa7.types = await providedTypes();
		const named = roa7.types.filter((type) => type.displayName === credentialDisplayName);
		expect(named.length, `credential types with display name ${credentialDisplayName}`).toBe(1);
		roa7.credential = named[0] as CredentialType;
	}
	return roa7.credential;
}

function fieldsOf(credential: CredentialType): CredentialProperty[] {
	expect(Array.isArray(credential.properties), 'the credential type has no properties list').toBe(true);
	return credential.properties as CredentialProperty[];
}

function contactField(credential: CredentialType): CredentialProperty {
	const fields = fieldsOf(credential).filter((field) => field.displayName === 'Contact');
	expect(fields.length, 'fields with display name Contact').toBe(1);
	return fields[0] as CredentialProperty;
}

// The credential data as n8n hands it over: the Contact under the name of the Contact field.
function credentialData(credential: CredentialType, contact: string): Record<string, unknown> {
	const name = contactField(credential).name;
	expect(typeof name, 'the Contact field has no name').toBe('string');
	return { [name as string]: contact };
}

function contactOf(roa7: Roa7): string {
	expect(roa7.selected, 'the scenario selected no credential').toBe(true);
	return roa7.contact as string;
}

// n8n's HTTP helpers on the fake execution context. Any call is recorded as a request and fails.
function recordingHelpers(roa7: Roa7): Record<string, unknown> {
	return new Proxy(
		{},
		{
			get: (_target, property) => {
				return async (...args: unknown[]) => {
					roa7.sent.push({ helper: String(property), args });
					throw new Error(`No request was expected, but helpers.${String(property)} was called`);
				};
			},
		},
	);
}

// The URL n8n sends for url and baseURL, combined as axios combines them.
function fullUrl(options: Record<string, unknown>): string {
	const url = String(options.url ?? '');
	const baseURL = options.baseURL;
	if (/^([a-z][a-z\d+\-.]*:)?\/\//i.test(url) || baseURL === undefined || baseURL === '') {
		return url;
	}
	return String(baseURL).replace(/\/+$/, '') + '/' + url.replace(/^\/+/, '');
}

function headerValues(options: Record<string, unknown>, name: string): unknown[] {
	const headers = (options.headers ?? {}) as Record<string, unknown>;
	return Object.keys(headers)
		.filter((key) => key.toLowerCase() === name.toLowerCase())
		.map((key) => headers[key]);
}

// The credential test request is taken as written. n8n would resolve expressions in it, which
// these steps do not, so a value that is an expression fails the scenario with this message.
function expectNoExpressions(value: unknown, path: string): void {
	if (typeof value === 'string') {
		expect(value.startsWith('='), `the credential test request holds an expression at ${path}`).toBe(false);
	} else if (value !== null && typeof value === 'object') {
		for (const [key, inner] of Object.entries(value)) {
			expectNoExpressions(inner, `${path}.${key}`);
		}
	}
}

function valueAt(value: unknown, dottedPath: string): unknown {
	let current = value;
	for (const key of dottedPath.split('.')) {
		if (current === null || typeof current !== 'object') return undefined;
		current = (current as Record<string, unknown>)[key];
	}
	return current;
}

// Stands for n8n's httpRequest helper: records the request, throws for a status outside 2xx
// unless ignoreHttpStatusErrors is set, and gives the body as n8n gives it, JSON parsed.
async function fakeHttpRequest(roa7: Roa7, options: Record<string, unknown>): Promise<Answer> {
	roa7.sent.push(options);
	const answer = roa7.answer ?? { status: 200, headers: { 'content-type': 'application/json' }, body: {} };
	if ((answer.status < 200 || answer.status > 299) && options.ignoreHttpStatusErrors !== true) {
		throw Object.assign(new Error(`Request failed with status code ${answer.status}`), {
			httpCode: String(answer.status),
		});
	}
	return answer;
}

// Runs the credential test as n8n runs a declarative one, and records whether it passed.
async function runCredentialTest(roa7: Roa7): Promise<void> {
	const credential = await credentialOf(roa7);
	const test = credential.test as { request?: unknown; rules?: unknown } | undefined;
	expect(
		test !== null && typeof test === 'object' && typeof test.request === 'object' && test.request !== null,
		'the credential type has no test request (ICredentialTestRequest)',
	).toBe(true);
	expect(typeof credential.authenticate, 'the credential type has no authenticate function').toBe('function');
	const request = structuredClone(test?.request) as Record<string, unknown>;
	expectNoExpressions(request, 'request');
	const data = credentialData(credential, contactOf(roa7));
	roa7.attempted = true;
	try {
		const authenticate = credential.authenticate as Authenticate;
		const options = await authenticate.call(credential, data, {
			...request,
			headers: { ...((request.headers ?? {}) as Record<string, unknown>) },
		});
		const response = await fakeHttpRequest(roa7, options);
		// A responseSuccessBody rule fails the test when the body holds its value at its key.
		const rules = Array.isArray(test?.rules) ? (test?.rules as CredentialTestRule[]) : [];
		const failed = rules.some(
			(rule) =>
				rule.type === 'responseSuccessBody' &&
				valueAt(response.body, String(rule.properties?.key)) === rule.properties?.value,
		);
		roa7.testResult = failed ? 'Error' : 'OK';
	} catch (error) {
		roa7.testResult = 'Error';
		roa7.testError = error;
	}
}

function onlySent(roa7: Roa7): Record<string, unknown> {
	expect(roa7.sent.length, 'number of requests sent').toBe(1);
	return roa7.sent[0] as Record<string, unknown>;
}

// The credential form

Given('the credential types the package provides', async (state: Roa7State) => {
	stateOf(state).types = await providedTypes();
});

When(/^a user creates a credential of type "([^"]*)"$/, async (state: Roa7State, displayName: string) => {
	expect(displayName).toBe(credentialDisplayName);
	await credentialOf(stateOf(state));
});

Then(
	/^the package provides exactly one credential type, with display name "([^"]*)"$/,
	(state: Roa7State, displayName: string) => {
		const types = stateOf(state).types ?? [];
		expect(types.length, 'number of credential types the package provides').toBe(1);
		expect(types[0]?.displayName).toBe(displayName);
	},
);

Then(/^the form has exactly one field, with display name "([^"]*)"$/, (state: Roa7State, displayName: string) => {
	const fields = fieldsOf(stateOf(state).credential as CredentialType);
	expect(fields.length, 'number of fields on the credential form').toBe(1);
	expect(fields[0]?.displayName).toBe(displayName);
});

Then('Contact is required', (state: Roa7State) => {
	expect(contactField(stateOf(state).credential as CredentialType).required).toBe(true);
});

Then('Contact is a text field shown as plain text, not as a password field', (state: Roa7State) => {
	const field = contactField(stateOf(state).credential as CredentialType);
	expect(field.type).toBe('string');
	expect(field.typeOptions?.password, 'the Contact field is a password field').not.toBe(true);
});

Then("the Contact field's default value is the empty text", (state: Roa7State) => {
	expect(contactField(stateOf(state).credential as CredentialType).default).toBe('');
});

// The credential

Given('no MET Norway Weather API credential is selected', (state: Roa7State) => {
	stateOf(state).selected = false;
});

Given(/^a MET Norway Weather API credential whose Contact is "([^"]*)"$/, (state: Roa7State, contact: string) => {
	const roa7 = stateOf(state);
	roa7.selected = true;
	roa7.contact = contact;
});

// The check before a request of the node

When('the node is about to send a request to MET Norway', async (state: Roa7State) => {
	const roa7 = stateOf(state);
	expect(roa7.selected, 'the scenario says nothing about the credential').toBeDefined();
	let typeName: unknown;
	let data: Record<string, unknown> | undefined;
	if (roa7.selected === true) {
		const credential = await credentialOf(roa7);
		typeName = credential.name;
		data = credentialData(credential, contactOf(roa7));
	}
	const { getContact } = (await import(/* @vite-ignore */ contactModule)) as {
		getContact: (context: unknown) => Promise<string>;
	};
	// Stands for an n8n execution context. getCredentials rejects as n8n's does when no
	// credential of the type is selected.
	const context = {
		getNode: () => node,
		getCredentials: async (type: string) => {
			if (roa7.selected !== true) {
				throw new NodeOperationError(node, `Node does not have any credentials set for "${type}"`);
			}
			if (type !== typeName) {
				throw new NodeOperationError(node, `Node type "${node.type}" does not have any credentials of type "${type}" defined`);
			}
			return { ...data };
		},
		helpers: recordingHelpers(roa7),
	};
	roa7.attempted = true;
	try {
		await getContact(context);
	} catch (error) {
		roa7.thrown = error;
	}
});

Then('no request is sent', (state: Roa7State) => {
	const roa7 = stateOf(state);
	expect(roa7.attempted, 'nothing was attempted').toBe(true);
	expect(roa7.sent.length, 'number of requests sent').toBe(0);
});

function inputError(roa7: Roa7): NodeOperationError {
	expect(roa7.thrown, 'the node did not fail').toBeDefined();
	expect(roa7.thrown, 'the error is not an input error').toBeInstanceOf(NodeOperationError);
	expect(roa7.thrown, 'the error is an API error').not.toBeInstanceOf(NodeApiError);
	return roa7.thrown as NodeOperationError;
}

Then(
	/^the node fails with an input error whose message is "([^"]*)"$/,
	(state: Roa7State, message: string) => {
		expect(inputError(stateOf(state)).message).toBe(message);
	},
);

Then(/^the input error's description is exactly "([^"]*)"$/, (state: Roa7State, description: string) => {
	expect(inputError(stateOf(state)).description).toBe(description);
});

// The credential test

Given(
	/^MET answers with (test\/fixtures\/[^ ,]+\.json), served with the status and headers in (test\/fixtures\/[^ ]+\.meta\.json)$/,
	(state: Roa7State, bodyFile: string, metaFile: string) => {
		const meta = readJson(metaFile) as { response: { status: number; headers: Record<string, string> } };
		stateOf(state).answer = {
			status: meta.response.status,
			headers: { ...meta.response.headers },
			body: readJson(bodyFile),
		};
	},
);

Given(/^MET answers with status (\d{3}) and an empty body$/, (state: Roa7State, status: string) => {
	stateOf(state).answer = { status: Number(status), headers: { 'content-length': '0' }, body: '' };
});

When('the user tests the credential', async (state: Roa7State) => {
	await runCredentialTest(stateOf(state));
});

// Also used by test/acceptance/ROA-8/requests.feature, which defines the same text. This
// definition has priority 1 and checks the requests of ROA-8 the way ROA-8 does when the
// scenario is not one of these.
Then(
	'exactly one request is sent',
	(state: Roa7State) => {
		if (state.roa7 === undefined) {
			expect(state.roa8?.sent?.length ?? 0, 'number of requests sent').toBe(1);
			return;
		}
		onlySent(state.roa7);
	},
	1,
);

Then(/^it is "([A-Z]+) ([^"]+)"$/, (state: Roa7State, method: string, url: string) => {
	const options = onlySent(stateOf(state));
	expect(options.method === undefined ? 'GET' : options.method).toBe(method);
	expect(fullUrl(options)).toBe(url);
});

Then('it has no query parameters', (state: Roa7State) => {
	const options = onlySent(stateOf(state));
	expect(Object.keys((options.qs ?? {}) as object), 'the request carries query parameters in qs').toEqual([]);
	expect(fullUrl(options)).not.toContain('?');
});

Then(
	/^it carries "User-Agent: n8n-nodes-metno\/" followed by the version, one space and "([^"]*)"$/,
	(state: Roa7State, contact: string) => {
		const options = onlySent(stateOf(state));
		expect(headerValues(options, 'User-Agent')).toEqual([`n8n-nodes-metno/${packageVersion()} ${contact}`]);
	},
);

Then(/^the credential test (passes|fails)$/, (state: Roa7State, outcome: string) => {
	const roa7 = stateOf(state);
	expect(roa7.testResult, 'the credential test did not run').toBeDefined();
	expect(roa7.testResult).toBe(outcome === 'passes' ? 'OK' : 'Error');
});
