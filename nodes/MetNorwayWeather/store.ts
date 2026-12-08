// The store of MET's last answers, kept in the workflow static data of each node (R-CA-01 to
// R-CA-05, R-CA-11). One entry per normalised request URL holds the body, status, headers and
// timing of the last 200 or 203 answer, and the time before which the node must not ask again.
// Everything kept is a JSON value, so the static data survives a save and a load unchanged.
// The limits of the store and the timing kept without a body are ROA-28 (R-CA-12, R-CA-13).

import { metBase } from './transport';
import { httpDateToIso } from './source';

const minuteMs = 60 * 1000;

// The five-minute floor that every product has (R-CA-03). MET has sent a 304, and the status
// endpoint a 200, whose Expires was already past.
export const floorMs = 5 * minuteMs;

// The 10-minute minimum of Weather Alert, as MetAlerts allows polling (R-CA-05).
export const alertMinimumMs = 10 * minuteMs;

// The Forecast minimum inside the two Nordic boxes, and elsewhere (R-CA-04).
export const nordicForecastMinimumMs = 30 * minuteMs;
export const otherForecastMinimumMs = 180 * minuteMs;

// Limits of the store (ROA-28, R-CA-12, R-CA-13). Workflow static data is saved with the workflow,
// so the bodies kept are few and small. A kilobyte and a megabyte are 1024 bytes here.
export const maxBodyBytes = 512 * 1024;
export const maxStoredBytes = 1024 * 1024;
export const maxStoredBodies = 20;
export const maxTimedUrls = 200;

// The hold on a URL after a 502, 503 or 504, and the pause of the node after a 429 (R-ER-13, R-ER-14).
export const serverFaultHoldMs = 60 * 1000;
export const pauseAfter429Ms = 10 * minuteMs;

// Key of the store inside the static data of a node. Its value maps each normalised URL to its entry.
const storeKey = 'responses';
// Key of the timing of every URL the node has asked (ROA-28). Its value maps each normalised URL to
// { nextAllowedAt }, and the first key is the oldest timing.
const timingsKey = 'timings';
// Key of the pause after a 429 (ROA-28): the time before which no request is sent.
const pauseKey = 'pausedUntil';

/** The fields of one stored entry (see docs/decisions/ROA-25.md and docs/decisions/ROA-28.md). */
export interface StoredResponse {
	url: string;
	body: unknown;
	status: number;
	/** The raw Last-Modified header, exactly as received, or null when MET sent none. */
	lastModified: string | null;
	/** The raw Expires header, exactly as received, or null. */
	expires: string | null;
	/** The raw Date header, exactly as received, or null. */
	date: string | null;
	/** The time of the answer's receipt, in milliseconds since 1970. */
	fetchedAt: number;
	/** The same instant as fetchedAt: the time of the receipt. */
	receivedAt: number;
	/** The time of the last revalidation, or null (ROA-26 sets it). */
	revalidatedAt: number | null;
	/** The time before which the URL is not asked for again, in milliseconds since 1970. */
	nextAllowedAt: number;
	/** The size of the body as JSON text, in bytes (ROA-28). Set when the entry is stored. */
	bodyBytes?: number;
	/** True for a CAP file, which is removed only after the other bodies (ROA-28, R-CA-12). */
	lastToEvict?: boolean;
}

/**
 * The normalised URL of a request path, such as `/locationforecast/2.0/compact?lat=60.3913`:
 * the base, then the path, then the query parameters with empty values left out, sorted by name
 * (R-CA-02).
 */
export function normalisedUrl(path: string): string {
	const url = new URL(metBase + path);
	const pairs = [...url.searchParams.entries()].filter(([, value]) => value !== '');
	pairs.sort(([first], [second]) => (first < second ? -1 : first > second ? 1 : 0));
	url.search = new URLSearchParams(pairs).toString();
	return url.href;
}

/**
 * The Forecast minimum for a point (R-CA-04): 30 minutes inside latitude 55.0 to 71.5 with
 * longitude 4.0 to 20.0, or latitude 60.0 to 71.5 with longitude 20.0 to 31.5, and 3 hours
 * elsewhere. The bounds are inclusive.
 */
export function forecastMinimumMs(latitude: number, longitude: number): number {
	const firstBox = latitude >= 55 && latitude <= 71.5 && longitude >= 4 && longitude <= 20;
	const secondBox = latitude >= 60 && latitude <= 71.5 && longitude >= 20 && longitude <= 31.5;
	return firstBox || secondBox ? nordicForecastMinimumMs : otherForecastMinimumMs;
}

// A HTTP date header as milliseconds since 1970, or undefined when it is missing or unreadable.
function headerTime(value: string | null): number | undefined {
	const iso = httpDateToIso(value ?? undefined);
	return iso === null ? undefined : Date.parse(iso);
}

/**
 * The next allowed time (R-CA-03): the latest of Expires moved to the local clock (receipt time
 * plus Expires minus Date), the receipt time plus the product minimum, and the receipt time plus
 * the five-minute floor. A missing Expires or Date counts as the receipt time, which is zero
 * minutes later. All values are milliseconds since 1970.
 */
export function nextAllowedTime(options: {
	receivedAt: number;
	expires: string | null;
	date: string | null;
	minimumMs: number;
}): number {
	const expiresAt = headerTime(options.expires);
	const dateAt = headerTime(options.date);
	const serverDelta = expiresAt !== undefined && dateAt !== undefined ? expiresAt - dateAt : 0;
	return options.receivedAt + Math.max(serverDelta, options.minimumMs, floorMs);
}

// The value of a header, found without regard to case, as MET sent it. Null when it is absent.
export function rawHeader(headers: Record<string, unknown>, name: string): string | null {
	const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name);
	const value = key === undefined ? undefined : headers[key];
	return typeof value === 'string' ? value : null;
}

/**
 * The entry for an answer that replaces the stored one (R-CA-11): the body and status as received,
 * the Last-Modified, Expires and Date headers exactly as received, and the times (R-CA-03).
 */
export function entryFor(options: {
	url: string;
	body: unknown;
	status: number;
	headers: Record<string, unknown>;
	receivedAt: number;
	minimumMs: number;
	lastToEvict?: boolean;
}): StoredResponse {
	const expires = rawHeader(options.headers, 'expires');
	const date = rawHeader(options.headers, 'date');
	return {
		url: options.url,
		body: options.body,
		status: options.status,
		lastModified: rawHeader(options.headers, 'last-modified'),
		expires,
		date,
		fetchedAt: options.receivedAt,
		receivedAt: options.receivedAt,
		revalidatedAt: null,
		nextAllowedAt: nextAllowedTime({
			receivedAt: options.receivedAt,
			expires,
			date,
			minimumMs: options.minimumMs,
		}),
		lastToEvict: options.lastToEvict === true,
	};
}

/**
 * The entry after a 304 (R-CA-08): the body, status, Last-Modified and fetchedAt stay as they
 * were, and Expires, Date and the receipt time become those of the 304. The 304 sets revalidatedAt
 * to its receipt time, and the next allowed time is computed as R-CA-03 says. The argument is not
 * changed.
 */
export function revalidatedEntry(
	entry: StoredResponse,
	options: { headers: Record<string, unknown>; receivedAt: number; minimumMs: number },
): StoredResponse {
	const expires = rawHeader(options.headers, 'expires');
	const date = rawHeader(options.headers, 'date');
	return {
		...entry,
		expires,
		date,
		receivedAt: options.receivedAt,
		revalidatedAt: options.receivedAt,
		nextAllowedAt: nextAllowedTime({
			receivedAt: options.receivedAt,
			expires,
			date,
			minimumMs: options.minimumMs,
		}),
	};
}

// The record kept under a key of the static data, as an object. A new one when the key holds none.
function recordOf(staticData: Record<string, unknown>, key: string): Record<string, unknown> {
	const current = staticData[key];
	return current !== null && typeof current === 'object' && !Array.isArray(current)
		? (current as Record<string, unknown>)
		: {};
}

// The size of a body as JSON text, in bytes. The stored form is JSON, so this is its size (ROA-28).
function bodyByteLength(body: unknown): number {
	const text = JSON.stringify(body);
	return text === undefined ? 0 : Buffer.byteLength(text, 'utf8');
}

// Sets the next allowed time of a URL in the timing record. A URL moves to the newest place, so the
// first key of the record is always the oldest timing. The oldest timings go past the limit, with
// their bodies, so that a body is never kept without its timing (ROA-28, R-CA-13).
function writeTiming(staticData: Record<string, unknown>, url: string, nextAllowedAt: number): void {
	const timings = recordOf(staticData, timingsKey);
	delete timings[url];
	timings[url] = { nextAllowedAt };
	const urls = Object.keys(timings);
	if (urls.length > maxTimedUrls) {
		const responses = recordOf(staticData, storeKey);
		for (const oldest of urls.slice(0, urls.length - maxTimedUrls)) {
			delete timings[oldest];
			delete responses[oldest];
		}
		staticData[storeKey] = responses;
	}
	staticData[timingsKey] = timings;
}

// Removes bodies, the least recently used first, until their count and total size are within the
// limits. A CAP file goes only when no other body is left (ROA-28, R-CA-12). The first key of the
// store is the least recently used body.
function evictBodies(responses: Record<string, unknown>): void {
	for (;;) {
		const urls = Object.keys(responses);
		const total = urls.reduce(
			(sum, url) => sum + ((responses[url] as StoredResponse).bodyBytes ?? 0),
			0,
		);
		if (urls.length <= maxStoredBodies && total <= maxStoredBytes) {
			return;
		}
		const victim =
			urls.find((url) => (responses[url] as StoredResponse).lastToEvict !== true) ?? urls[0];
		if (victim === undefined) {
			return;
		}
		delete responses[victim];
	}
}

/**
 * Records an answer in the static data of a node, replacing the entry with the same URL (R-CA-11).
 * Its timing is always kept. Its body is kept unless it is over 512 kB, and older bodies make room
 * for it (ROA-28, R-CA-12). A body that is not kept leaves no body under its URL.
 */
export function storeResponse(staticData: Record<string, unknown>, entry: StoredResponse): void {
	const responses = recordOf(staticData, storeKey);
	delete responses[entry.url];
	const bytes = bodyByteLength(entry.body);
	if (bytes <= maxBodyBytes) {
		responses[entry.url] = structuredClone({ ...entry, bodyBytes: bytes });
	}
	staticData[storeKey] = responses;
	writeTiming(staticData, entry.url, entry.nextAllowedAt);
	evictBodies(responses);
}

/**
 * The stored entry of one URL, as a copy, or undefined when no body is kept for it. The argument is
 * not changed.
 */
export function storedEntry(staticData: unknown, url: string): StoredResponse | undefined {
	if (staticData === null || typeof staticData !== 'object') {
		return undefined;
	}
	const responses = (staticData as Record<string, unknown>)[storeKey];
	if (responses === null || typeof responses !== 'object' || Array.isArray(responses)) {
		return undefined;
	}
	const entry = (responses as Record<string, unknown>)[url];
	return entry === undefined ? undefined : (structuredClone(entry) as StoredResponse);
}

/** Makes the body of a URL the most recently used one, so that it is removed last (ROA-28). */
export function touchStored(staticData: Record<string, unknown>, url: string): void {
	const responses = recordOf(staticData, storeKey);
	const entry = responses[url];
	if (entry !== undefined) {
		delete responses[url];
		responses[url] = entry;
		staticData[storeKey] = responses;
	}
}

/**
 * The time before which a URL is not asked for again, from its timing, which is kept after its body
 * is removed (ROA-28). Undefined when no timing is kept for the URL. The argument is not changed.
 */
export function nextAllowedFor(staticData: unknown, url: string): number | undefined {
	if (staticData === null || typeof staticData !== 'object') {
		return undefined;
	}
	const timings = (staticData as Record<string, unknown>)[timingsKey];
	if (timings === null || typeof timings !== 'object' || Array.isArray(timings)) {
		return undefined;
	}
	const timing = (timings as Record<string, { nextAllowedAt?: unknown } | undefined>)[url];
	return typeof timing?.nextAllowedAt === 'number' ? timing.nextAllowedAt : undefined;
}

/**
 * Holds a URL until the given time, after a 502, 503 or 504 (R-ER-14, ROA-28). The later of that
 * time and the time already kept is used, and a stored body gets the same next allowed time.
 */
export function holdUrl(staticData: Record<string, unknown>, url: string, untilMs: number): void {
	const until = Math.max(nextAllowedFor(staticData, url) ?? -Infinity, untilMs);
	writeTiming(staticData, url, until);
	const responses = recordOf(staticData, storeKey);
	const entry = responses[url] as StoredResponse | undefined;
	if (entry !== undefined) {
		responses[url] = { ...entry, nextAllowedAt: until };
		staticData[storeKey] = responses;
	}
}

/** The time before which the node sends no request after a 429, or undefined (R-ER-13, ROA-28). */
export function pausedUntil(staticData: unknown): number | undefined {
	if (staticData === null || typeof staticData !== 'object') {
		return undefined;
	}
	const value = (staticData as Record<string, unknown>)[pauseKey];
	return typeof value === 'number' ? value : undefined;
}

/** Pauses every request of the node until the given time (R-ER-13, ROA-28). */
export function pauseNode(staticData: Record<string, unknown>, untilMs: number): void {
	staticData[pauseKey] = Math.max(pausedUntil(staticData) ?? -Infinity, untilMs);
}

/**
 * The entries in the static data of a node, one object per entry, in any order. The argument is
 * not changed, and each object is a copy.
 */
export function storedEntries(staticData: unknown): StoredResponse[] {
	if (staticData === null || typeof staticData !== 'object') {
		return [];
	}
	const responses = (staticData as Record<string, unknown>)[storeKey];
	if (responses === null || typeof responses !== 'object' || Array.isArray(responses)) {
		return [];
	}
	return Object.values(responses as Record<string, StoredResponse>).map((entry) =>
		structuredClone(entry),
	);
}
