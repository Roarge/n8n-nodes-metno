// Step definitions for test/acceptance/ROA-20/text-forecast.feature (R-TX-01, R-TX-02, R-OUT-11
// for Text Forecast). See README.md in this directory.
//
// The node is run by the step "the node runs for one input item" of
// test/acceptance/ROA-11/forecast.steps.mts, with its fake execution context and HTTP helpers. That
// step sets Resource and Operation from state.roa11.common. It builds the parameters of each input
// item by calling map on state.roa11.items, so the steps below give it an items list whose map
// also sets Forecast Type, Language, Output and Include Geometry, in that order, on the
// parameters it builds. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import { repoFile } from '../ROA-11/package-loader.mts';
import { optionsOf, textForecastParameters, type NodeProperty } from './parameters.mts';

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

// The part of the ROA-11 state these steps use. See test/acceptance/ROA-11/forecast.steps.mts.
interface Roa11 {
	common: Record<string, string | number>;
	items: Array<Record<string, string | number>>;
	answers: Map<number, Answer>;
	defaultAnswer?: Answer;
	sent: Array<{ helper: string; options: Record<string, unknown> }>;
	ran: boolean;
	output?: unknown;
	failure?: unknown;
}

interface Roa20 {
	forecastType?: string;
	language?: string;
	output?: string;
	includeGeometry?: boolean;
	// MET's body in this scenario, as parsed JSON.
	body?: Record<string, unknown>;
	// The parameters read by "the node's parameters are read".
	parameters?: Awaited<ReturnType<typeof textForecastParameters>>;
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
	roa20?: Roa20;
}

type Item = { json: Record<string, unknown> };

// The parameters object the ROA-11 runner builds for an item. See ItemParameters there.
interface RunnerParameters {
	shownByDisplayName(displayName: string): NodeProperty;
	setByDisplayName(displayName: string, given: string | number): void;
	set(name: string, value: unknown): void;
}

function isRunnerParameters(value: unknown): value is RunnerParameters {
	return (
		value !== null &&
		typeof value === 'object' &&
		typeof (value as RunnerParameters).setByDisplayName === 'function' &&
		typeof (value as RunnerParameters).shownByDisplayName === 'function'
	);
}

function roa20Of(state: State): Roa20 {
	state.roa20 ??= {};
	return state.roa20;
}

function roa11Of(state: State): Roa11 {
	if (state.roa11 === undefined) {
		const roa11: Roa11 = { common: {}, items: [{}], answers: new Map(), sent: [], ran: false };
		state.roa11 = roa11;
		state.roa8 = { sent: roa11.sent };
	}
	return state.roa11;
}

// Sets up a scenario of Text Forecast Get. Every request is answered with 200 and an empty
// feature collection unless the scenario names a response.
function textForecast(state: State, settings: Omit<Roa20, 'body' | 'parameters'>): void {
	const roa20 = roa20Of(state);
	Object.assign(roa20, settings);
	const roa11 = roa11Of(state);
	roa11.common = { Resource: 'Text Forecast', Operation: 'Get' };
	roa11.defaultAnswer ??= {
		statusCode: 200,
		headers: { 'content-type': 'application/json' },
		body: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [] }), 'utf8'),
	};
	const items: Array<Record<string, string | number>> = [{}];
	Object.defineProperty(items, 'map', {
		enumerable: false,
		value(this: unknown[], callback: (entry: unknown, index: number, list: unknown[]) => unknown) {
			const result = Array.prototype.map.call(this, callback) as unknown[];
			for (const parameters of result) {
				if (isRunnerParameters(parameters)) {
					applyTextForecastSettings(roa20, parameters);
				}
			}
			return result;
		},
	});
	roa11.items = items;
}

function applyTextForecastSettings(roa20: Roa20, parameters: RunnerParameters): void {
	if (roa20.forecastType !== undefined) {
		parameters.setByDisplayName('Forecast Type', roa20.forecastType);
	}
	if (roa20.language !== undefined) {
		parameters.setByDisplayName('Language', roa20.language);
	}
	if (roa20.output !== undefined) {
		parameters.setByDisplayName('Output', roa20.output);
	}
	if (roa20.includeGeometry === true) {
		parameters.set(String(parameters.shownByDisplayName('Include Geometry').name), true);
	}
}

// An optional group that did not match comes as null or undefined.
function language(given: string | null | undefined): string | undefined {
	return given === undefined || given === null || given === 'not offered' ? undefined : given;
}

function recordedBody(file: string): Record<string, unknown> {
	return JSON.parse(readFileSync(repoFile(file), 'utf8')) as Record<string, unknown>;
}

// A recorded response as ROA-11 gives it: the recorded headers, and the body gzip-compressed when
// the recorded content-encoding is gzip.
function recordedAnswer(file: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(file.replace(/\.json$/, '.meta.json')), 'utf8')) as {
		response: { status: number; headers: Record<string, string> };
	};
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

// Reading the requests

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

function onlyRequest(state: State): Record<string, unknown> {
	const roa11 = roa11Of(state);
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.sent.length, 'number of requests sent').toBe(1);
	return (roa11.sent[0] as { options: Record<string, unknown> }).options;
}

// Reading the output

function outputItems(state: State): Item[] {
	const roa11 = roa11Of(state);
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node stopped with an error').toBeUndefined();
	expect(Array.isArray(roa11.output), 'the node returned no list of outputs').toBe(true);
	const items: Item[] = [];
	for (const output of roa11.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the node is not a list of items').toBe(true);
		items.push(...(output as Item[]));
	}
	return items;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function jsonOf(item: Item | undefined, n: number): Record<string, unknown> {
	expect(item, `output item ${n}`).toBeDefined();
	const json = (item as Item).json;
	expect(isObject(json), `the json of output item ${n} is an object`).toBe(true);
	return json;
}

function allJson(state: State): Array<Record<string, unknown>> {
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	return items.map((item, index) => jsonOf(item, index + 1));
}

function has(object: Record<string, unknown>, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function expectHolds(json: Record<string, unknown>, name: string, value: unknown, where: string): void {
	expect(has(json, name), `${where} holds a field named ${name}`).toBe(true);
	expect(json[name], `${name} of ${where}`).toStrictEqual(value);
}

function answeredFeatures(state: State): Array<Record<string, unknown>> {
	const body = roa20Of(state).body;
	expect(body, 'MET has been given no recorded answer').toBeDefined();
	const features = (body as Record<string, unknown>).features;
	expect(Array.isArray(features), 'the answer holds a features list').toBe(true);
	return features as Array<Record<string, unknown>>;
}

// "name "value", name "value" and name "value"" as pairs.
const pair = '[A-Za-z_][A-Za-z0-9_]* "[^"]*"';
const pairs = `${pair}(?:(?:, | and )${pair})*`;

function pairList(text: string): Array<[string, string]> {
	return [...text.matchAll(/([A-Za-z_][A-Za-z0-9_]*) "([^"]*)"/g)].map((match) => [
		match[1] as string,
		match[2] as string,
	]);
}

function ordinal(text: string): number {
	return text === 'first' ? 1 : Number.parseInt(text, 10);
}

// Given

Given('the Text Forecast resource with operation Get', (state: State) => {
	textForecast(state, {});
});

Given(/^Forecast Type (.+) and Language (.+)$/, (state: State, forecastType: string, given: string) => {
	textForecast(state, { forecastType, language: language(given) });
});

Given(/^the Text Forecast resource with operation Get and Forecast Type (.+)$/, (state: State, forecastType: string) => {
	textForecast(state, { forecastType });
});

Given(
	/^the Text Forecast resource with operation Get, Forecast Type (.+?)(?:, Language (.+?))? and Output (Simplified)$/,
	(state: State, forecastType: string, given: string | null | undefined, output: string) => {
		textForecast(state, { forecastType, language: language(given), output });
	},
);

Given(
	/^the Text Forecast resource with operation Get, Forecast Type (.+?), Language (.+?), Output (Simplified) and Include Geometry on$/,
	(state: State, forecastType: string, given: string, output: string) => {
		textForecast(state, { forecastType, language: language(given), output, includeGeometry: true });
	},
);

Given('Include Geometry left at its default', (state: State) => {
	delete roa20Of(state).includeGeometry;
});

Given(
	/^MET answers with the recorded response (test\/fixtures\/textforecast\/[a-z0-9-]+\.json) \(status 200\)$/,
	(state: State, file: string) => {
		const answer = recordedAnswer(file);
		expect(answer.statusCode, `recorded status of ${file}`).toBe(200);
		roa11Of(state).defaultAnswer = answer;
		roa20Of(state).body = recordedBody(file);
	},
);

Given(
	/^MET answers with status 200, content type application\/json and the body of (test\/fixtures\/textforecast\/[a-z0-9-]+\.json) with the top-level field "([^"]+)": "([^"]*)" added$/,
	(state: State, file: string, name: string, value: string) => {
		const body = { ...recordedBody(file), [name]: value };
		roa11Of(state).defaultAnswer = {
			statusCode: 200,
			headers: { 'content-type': 'application/json' },
			body: Buffer.from(JSON.stringify(body), 'utf8'),
		};
		roa20Of(state).body = body;
	},
);

// When

When("the node's parameters are read", async (state: State) => {
	const roa20 = roa20Of(state);
	roa20.parameters = await textForecastParameters(roa20.forecastType);
});

// Then: the request

Then(/^it sends one GET request to "(https:\/\/[^"]+)"$/, (state: State, address: string) => {
	const options = onlyRequest(state);
	expect(options.method === undefined ? 'GET' : options.method, 'method').toBe('GET');
	expect(requestUrl(options).split('?')[0], 'address without the query').toBe(address);
});

Then('the request has no query parameters', (state: State) => {
	const url = requestUrl(onlyRequest(state));
	const index = url.indexOf('?');
	const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	expect(query, 'query of the request').toBe('');
});

// Then: the parameters

Then(
	/^Language (is shown, as a parameter of its own beside Forecast Type|is not shown)$/,
	(state: State, shown: string) => {
		const parameters = roa20Of(state).parameters;
		expect(parameters, 'the parameters have not been read').toBeDefined();
		const read = parameters as NonNullable<Roa20['parameters']>;
		if (shown === 'is not shown') {
			expect(read.shown('Language').length, 'parameters named Language shown').toBe(0);
			return;
		}
		const languageParameter = read.only('Language');
		const forecastType = read.only('Forecast Type');
		expect(languageParameter.name, 'name of Language').not.toBe(forecastType.name);
		expect(languageParameter.type, 'type of Language').toBe('options');
		const names = optionsOf(languageParameter).map((option) => option.name);
		expect(names, 'options of Language').toContain('English');
		expect(names, 'options of Language').toContain('Norwegian');
	},
);

Then('Include Geometry is a boolean whose default is false', (state: State) => {
	const parameters = roa20Of(state).parameters;
	expect(parameters, 'the parameters have not been read').toBeDefined();
	const includeGeometry = (parameters as NonNullable<Roa20['parameters']>).only('Include Geometry');
	expect(includeGeometry.type, 'type of Include Geometry').toBe('boolean');
	expect(includeGeometry.default, 'default of Include Geometry').toBe(false);
});

// Then: the items

Then(/^it outputs (\d+) items, one per feature, in MET's order$/, (state: State, count: string) => {
	const items = outputItems(state);
	const features = answeredFeatures(state);
	expect(features.length, 'number of features in the answer').toBe(Number(count));
	expect(items.length, 'number of output items').toBe(Number(count));
	features.forEach((feature, index) => {
		const json = jsonOf(items[index], index + 1);
		for (const [name, value] of Object.entries(feature.properties as Record<string, unknown>)) {
			expectHolds(json, name, value, `output item ${index + 1}`);
		}
	});
});

Then(/^it outputs (\d+) items$/, (state: State, count: string) => {
	expect(outputItems(state).length, 'number of output items').toBe(Number(count));
});

Then(
	new RegExp(`^the (first|\\d+th) item holds (${pairs})(, each an empty string| with its trailing space)?$`),
	(state: State, which: string, list: string, note: string | undefined) => {
		const n = ordinal(which);
		const json = jsonOf(outputItems(state)[n - 1], n);
		const expected = pairList(list);
		expect(expected.length, 'fields named in the step').toBeGreaterThan(0);
		for (const [name, value] of expected) {
			expectHolds(json, name, value, `output item ${n}`);
			if (note === ', each an empty string') {
				expect(json[name], `${name} of output item ${n}`).toBe('');
			}
			if (note === ' with its trailing space') {
				expect(String(json[name]).endsWith(' '), `${name} of output item ${n} ends with a space`).toBe(true);
			}
		}
	},
);

Then(new RegExp(`^every item holds (${pairs})$`), (state: State, list: string) => {
	const expected = pairList(list);
	allJson(state).forEach((json, index) => {
		for (const [name, value] of expected) {
			expectHolds(json, name, value, `output item ${index + 1}`);
		}
	});
});

Then(
	/^every item holds synoptic equal to the top-level "synoptic" of the response, (\d+) characters starting "([^"]*)"$/,
	(state: State, length: string, start: string) => {
		const body = roa20Of(state).body;
		expect(body, 'MET has been given no recorded answer').toBeDefined();
		const synoptic = (body as Record<string, unknown>).synoptic;
		expect(typeof synoptic, 'top-level synoptic of the answer').toBe('string');
		expect((synoptic as string).length, 'length of the synoptic text').toBe(Number(length));
		expect((synoptic as string).startsWith(start), 'start of the synoptic text').toBe(true);
		allJson(state).forEach((json, index) => {
			expectHolds(json, 'synoptic', synoptic, `output item ${index + 1}`);
		});
	},
);

Then(/^no item has a field ((?:"[^"]+"(?:, | or )?)+)$/, (state: State, list: string) => {
	const names = [...list.matchAll(/"([^"]+)"/g)].map((match) => match[1] as string);
	allJson(state).forEach((json, index) => {
		for (const name of names) {
			expect(has(json, name), `output item ${index + 1} has a field named ${name}`).toBe(false);
		}
	});
});

Then(/^none of the (\d+) items has a field "([^"]+)"$/, (state: State, count: string, name: string) => {
	const all = allJson(state);
	expect(all.length, 'number of output items').toBe(Number(count));
	all.forEach((json, index) => {
		expect(has(json, name), `output item ${index + 1} has a field named ${name}`).toBe(false);
	});
});

Then(
	/^every one of the (\d+) items holds geometry deeply equal to the geometry of its feature$/,
	(state: State, count: string) => {
		const all = allJson(state);
		const features = answeredFeatures(state);
		expect(features.length, 'number of features in the answer').toBe(Number(count));
		expect(all.length, 'number of output items').toBe(Number(count));
		features.forEach((feature, index) => {
			expectHolds(all[index] as Record<string, unknown>, 'geometry', feature.geometry, `output item ${index + 1}`);
		});
	},
);

Then(
	/^the first item's geometry has type "([^"]+)" and its first position is (\[[^\]]+\])$/,
	(state: State, type: string, position: string) => {
		const json = jsonOf(outputItems(state)[0], 1);
		expect(isObject(json.geometry), 'geometry of the first item is an object').toBe(true);
		const geometry = json.geometry as Record<string, unknown>;
		expect(geometry.type, 'type of the geometry').toBe(type);
		const rings = geometry.coordinates as unknown[][];
		expect(Array.isArray(rings) && Array.isArray(rings[0]), 'the geometry holds a ring').toBe(true);
		expect((rings[0] as unknown[])[0], 'first position').toStrictEqual(JSON.parse(position));
	},
);
