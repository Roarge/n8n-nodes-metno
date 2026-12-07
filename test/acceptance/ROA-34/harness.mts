// Test support for the ROA-34 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. Parameters by display name, answers, request URLs and headers, and
// reading recorded responses. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import type { DataTable } from 'quickpickle';
import { expect } from 'vitest';
import { repoFile, type NodeProperty } from '../ROA-11/package-loader.mts';

export const contact = 'https://vaerlogg.no/kontakt';

export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
	// The body as plain text, before any compression.
	text: string;
}

export type Item = { json: Record<string, unknown>; pairedItem?: unknown };

export function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

export function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Recorded responses

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

export function fixtureText(jsonFile: string): string {
	return readFileSync(repoFile(jsonFile), 'utf8');
}

export function fixtureFeatures(jsonFile: string): Array<Record<string, unknown>> {
	const parsed = JSON.parse(fixtureText(jsonFile)) as Record<string, unknown>;
	expect(Array.isArray(parsed.features), `${jsonFile} has a features list`).toBe(true);
	return parsed.features as Array<Record<string, unknown>>;
}

export function fixtureIds(jsonFile: string): string[] {
	return fixtureFeatures(jsonFile).map((feature) => String((feature.properties as Record<string, unknown>).id));
}

/** The ids of the later file that the earlier file does not hold, sorted. */
export function newIds(later: string, earlier: string): string[] {
	const before = new Set(fixtureIds(earlier));
	return fixtureIds(later)
		.filter((id) => !before.has(id))
		.sort();
}

/** The lower-case response headers of the .meta.json beside a recorded body. */
export function recordedHeaders(jsonFile: string): Record<string, string> {
	const meta = JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const headers: Record<string, string> = {};
	for (const [name, value] of Object.entries(meta.response.headers)) {
		headers[name.toLowerCase()] = value;
	}
	return headers;
}

/**
 * The recorded answer: status and lower-case headers from the .meta.json, the body
 * gzip-compressed when those headers say content-encoding gzip.
 */
export function recordedAnswer(jsonFile: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const plain = readFileSync(repoFile(jsonFile));
	const headers = recordedHeaders(jsonFile);
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body, text: plain.toString('utf8') };
}

/** A described answer: plain UTF-8 JSON with content-type application/json and the extra headers. */
export function describedAnswer(statusCode: number, text: string, extra: Record<string, string> = {}): Answer {
	const body = Buffer.from(text, 'utf8');
	return {
		statusCode,
		headers: { 'content-type': 'application/json', 'content-length': String(body.length), ...extra },
		body,
		text,
	};
}

/** A described answer with an empty body and only the headers given. */
export function emptyAnswer(statusCode: number, headers: Record<string, string> = { 'content-length': '0' }): Answer {
	return { statusCode, headers: { ...headers }, body: Buffer.alloc(0), text: '' };
}

/** The object the fake HTTP helpers resolve to. */
export function response(answer: Answer): unknown {
	return {
		statusCode: answer.statusCode,
		statusMessage: '',
		headers: { ...answer.headers },
		body: Buffer.from(answer.body),
	};
}

// Requests

/** The URL of a request: url, joined with baseURL when relative, then qs. */
export function requestUrl(options: Record<string, unknown>): string {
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

/** Checks one request: method absent or GET, the address before the query, the exact query pairs. */
export function expectRequest(options: Record<string, unknown>, address: string, query?: string[]): void {
	expect(options.method === undefined || options.method === 'GET', 'the request method is GET').toBe(true);
	const url = requestUrl(options);
	const index = url.indexOf('?');
	expect(index < 0 ? url : url.slice(0, index), 'the address of the request').toBe(address);
	if (query !== undefined) {
		const text = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
		const pairs = text === '' ? [] : text.split('&');
		expect([...pairs].sort(), 'the query of the request').toStrictEqual([...query].sort());
	}
}

/** The values of the request headers with this name, in any letter case, leaving out undefined. */
export function headerValues(options: Record<string, unknown>, name: string): unknown[] {
	const headers = options.headers;
	if (!isObject(headers)) {
		return [];
	}
	return Object.entries(headers)
		.filter(([key, value]) => key.toLowerCase() === name.toLowerCase() && value !== undefined)
		.map(([, value]) => value);
}

// Item fields as a table gives them

/**
 * A string field must equal the text. A number or boolean must give the text through String. Any
 * other value fails.
 */
export function expectFieldText(json: Record<string, unknown>, field: string, text: string): void {
	expect(has(json, field), `the item holds a field named ${field}`).toBe(true);
	const value = json[field];
	if (typeof value === 'string') {
		expect(value, `the value of ${field}`).toBe(text);
	} else {
		expect(['number', 'boolean'].includes(typeof value), `${field} is a string, number or boolean`).toBe(true);
		expect(String(value), `the value of ${field}`).toBe(text);
	}
}

/** The rows of a two-column table with the header field and value. */
export function tableRows(table: DataTable): Array<[string, string]> {
	expect(typeof table?.hashes, 'the step has a table').toBe('function');
	const rows = table.hashes();
	expect(rows.length, 'rows of the table').toBeGreaterThan(0);
	return rows.map((row) => {
		expect(Object.keys(row).sort(), 'the header of the table').toStrictEqual(['field', 'value']);
		return [String(row.field).trim(), String(row.value).trim()];
	});
}

export function listOf(text: string): string[] {
	return text.split(/, | or | and /).map((part) => part.trim());
}

// Parameters

export interface Found {
	property: NodeProperty;
	// The collection the parameter sits in, if it is not a top-level parameter.
	collection?: NodeProperty;
}

/**
 * The parameter values of a node, keyed by parameter name, as n8n holds them. A parameter is found
 * by display name among those shown for the values set so far, at the top level or as an option of
 * a shown collection. byName lists display names whose option is chosen by its name only.
 */
export class Parameters {
	private readonly values: Record<string, unknown> = {};

	constructor(
		private readonly properties: NodeProperty[],
		private readonly byName: ReadonlySet<string> = new Set(),
	) {}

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

	find(displayName: string): Found {
		const found: Found[] = [];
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
		return found[0] as Found;
	}

	set(displayName: string, given: string | boolean): void {
		const { property, collection } = this.find(displayName);
		let value: unknown;
		if (property.type === 'options') {
			expect(Array.isArray(property.options), `parameter ${displayName} has options`).toBe(true);
			const options = property.options as Array<Record<string, unknown>>;
			let matches = this.byName.has(displayName) ? [] : options.filter((option) => option.value === String(given));
			if (matches.length === 0) {
				matches = options.filter(
					(option) => String(option.name).toLowerCase() === String(given).toLowerCase(),
				);
			}
			expect(matches.length, `options of ${displayName} that match ${String(given)}`).toBe(1);
			value = (matches[0] as Record<string, unknown>).value;
		} else if (property.type === 'boolean') {
			expect(typeof given, `${displayName} is set on or off`).toBe('boolean');
			value = given;
		} else if (property.type === 'string') {
			value = String(given);
		} else {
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

	/** getNodeParameter: the value set, else the shown default, else the fallback, else throws. */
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

/** "Language "no", Include Alerts Active at Start off" as display names and values. */
export function parseSettings(list: string): Array<[string, string | boolean]> {
	const settings: Array<[string, string | boolean]> = [];
	for (const part of list.split(/, | and /)) {
		const text = /^(.+?) "([^"]*)"$/.exec(part);
		const flag = /^(.+) (on|off)$/.exec(part);
		if (text !== null) {
			settings.push([text[1] as string, text[2] as string]);
		} else {
			expect(flag, `${part} is a parameter with a value, or on or off`).not.toBeNull();
			settings.push([(flag as RegExpExecArray)[1] as string, (flag as RegExpExecArray)[2] === 'on']);
		}
	}
	return settings;
}
