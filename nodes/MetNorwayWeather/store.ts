// The store of MET's last answers, kept in the workflow static data of each node (R-CA-01 to
// R-CA-05, R-CA-11 to R-CA-14, R-ER-13, R-ER-14). One entry per normalised request URL holds the
// timing of the last 200 or 203 answer, and its body while the body is kept, and the time before
// which the node must not ask again. Everything kept is a JSON value, so the static data survives
// a save and a load unchanged.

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

// The pause of every request after a 429 (R-ER-13), and the hold of one URL after a 502, 503 or
// 504 (R-ER-14), which is at least a minute.
export const pauseMs = 10 * minuteMs;
export const holdMs = minuteMs;

// Key of the store inside the static data of a node. Its value maps each normalised URL to its entry.
const storeKey = 'responses';
// Key of the time until which every request of the node is paused (R-ER-13).
const pauseKey = 'pausedUntil';

// Limits of the store (R-CA-12, R-CA-13). A body over 512 kB is not kept, at most 20 bodies and
// 1,000,000 bytes of bodies are kept, and the timing of at most 200 URLs. The sizes are decimal.
const maxBodyBytes = 512_000;
const maxBodies = 20;
const maxTotalBodyBytes = 1_000_000;
const maxTimings = 200;

/** The fields of one stored entry (see docs/decisions/ROA-25.md and docs/decisions/ROA-28.md). */
export interface StoredResponse {
	url: string;
	/** MET's body, or null when the body is not kept (ROA-28), so that only the timing remains. */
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
	/** The time the body was last received or served, in milliseconds since 1970 (ROA-28). */
	usedAt: number;
	/** The size of the body in bytes, or zero when there is none (ROA-28). */
	bodyBytes: number;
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

// The size of a body as it is kept: its JSON text, or the text itself when it is a string.
export function bodySize(body: unknown): number {
	if (body === null || body === undefined) {
		return 0;
	}
	return Buffer.byteLength(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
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
		usedAt: options.receivedAt,
		bodyBytes: bodySize(options.body),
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
		// The 304 serves the stored body, so the body counts as used at this time (R-CA-12, ROA-28 section 4).
		usedAt: options.receivedAt,
	};
}

// The map of entries inside the static data, or an empty one when there is none.
function responsesOf(staticData: Record<string, unknown>): Record<string, StoredResponse> {
	const current = staticData[storeKey];
	return current !== null && typeof current === 'object' && !Array.isArray(current)
		? (current as Record<string, StoredResponse>)
		: {};
}

// Whether an entry is a CAP file, which is removed last (R-CA-12).
function isCapEntry(entry: StoredResponse): boolean {
	return entry.url.includes('/metalerts/') && entry.url.includes('cap=');
}

// Whether an entry holds a body that is kept.
function hasBody(entry: StoredResponse): boolean {
	return entry.body !== null && entry.body !== undefined;
}

// Brings an entry stored before the limits up to the fields the limits read (ROA-28 sections 2 and
// 4): a missing bodyBytes is measured as bodySize measures a new body, and a missing usedAt counts
// as used at its receivedAt.
function completeEntry(entry: StoredResponse): void {
	if (typeof entry.bodyBytes !== 'number') {
		entry.bodyBytes = bodySize(entry.body);
	}
	if (typeof entry.usedAt !== 'number') {
		entry.usedAt = entry.receivedAt;
	}
}

// Keeps the store within its limits (R-CA-12, R-CA-13). A body over 512 kB is dropped. While more
// than 20 bodies, or more than 1,000,000 bytes of bodies, are kept, the least recently used body
// goes, with the CAP files last. While more than 200 URLs have timing, an entry without a body goes
// first, the one received longest ago; an entry with a body goes only when none is left, in the
// order of R-CA-12. So the limit of 200 does not remove a kept body while entries without one exist.
function enforceLimits(responses: Record<string, StoredResponse>): void {
	const entries = Object.values(responses);
	for (const entry of entries) {
		completeEntry(entry);
		if (hasBody(entry) && entry.bodyBytes > maxBodyBytes) {
			entry.body = null;
			entry.bodyBytes = 0;
		}
	}
	let held = entries.filter(hasBody);
	let total = held.reduce((sum, entry) => sum + entry.bodyBytes, 0);
	while (held.length > maxBodies || total > maxTotalBodyBytes) {
		let victim: StoredResponse | undefined;
		for (const entry of held) {
			if (victim === undefined || isBefore(entry, victim)) {
				victim = entry;
			}
		}
		if (victim === undefined) {
			break;
		}
		total -= victim.bodyBytes;
		victim.body = null;
		victim.bodyBytes = 0;
		held = held.filter((entry) => entry !== victim);
	}
	let urls = Object.keys(responses);
	while (urls.length > maxTimings) {
		const withoutBody = urls.filter((url) => !hasBody(responses[url] as StoredResponse));
		const candidates = withoutBody.length > 0 ? withoutBody : urls;
		let victimUrl: string | undefined;
		for (const url of candidates) {
			if (victimUrl === undefined) {
				victimUrl = url;
				continue;
			}
			const current = responses[url] as StoredResponse;
			const best = responses[victimUrl] as StoredResponse;
			const goesFirst =
				withoutBody.length > 0 ? current.receivedAt < best.receivedAt : isBefore(current, best);
			if (goesFirst) {
				victimUrl = url;
			}
		}
		if (victimUrl === undefined) {
			break;
		}
		delete responses[victimUrl];
		urls = urls.filter((url) => url !== victimUrl);
	}
}

// Whether `first` is removed before `second`: a body that is not a CAP file goes first, then the
// one used longest ago.
function isBefore(first: StoredResponse, second: StoredResponse): boolean {
	const firstCap = isCapEntry(first) ? 1 : 0;
	const secondCap = isCapEntry(second) ? 1 : 0;
	return firstCap !== secondCap ? firstCap < secondCap : first.usedAt < second.usedAt;
}

/** Records an entry in the static data of a node, replacing the one with the same URL (R-CA-11), within the limits (R-CA-12, R-CA-13). */
export function storeResponse(staticData: Record<string, unknown>, entry: StoredResponse): void {
	const responses = responsesOf(staticData);
	responses[entry.url] = structuredClone(entry);
	enforceLimits(responses);
	staticData[storeKey] = responses;
}

/**
 * Holds back a URL after a 502, 503 or 504 (R-ER-14): its next allowed time becomes `until` when
 * that is later. A URL with no entry gets one with no body, which keeps the timing.
 */
export function holdUrl(
	staticData: Record<string, unknown>,
	url: string,
	options: { until: number; now: number; status: number },
): void {
	const responses = responsesOf(staticData);
	const current = responses[url];
	if (current !== undefined) {
		current.nextAllowedAt = Math.max(current.nextAllowedAt, options.until);
	} else {
		responses[url] = {
			url,
			body: null,
			status: options.status,
			lastModified: null,
			expires: null,
			date: null,
			fetchedAt: options.now,
			receivedAt: options.now,
			revalidatedAt: null,
			nextAllowedAt: options.until,
			usedAt: options.now,
			bodyBytes: 0,
		};
	}
	enforceLimits(responses);
	staticData[storeKey] = responses;
}

/**
 * Sets the next allowed time of a URL after a 204 (ROA-89, docs/decisions/ROA-89.md): the time is
 * computed as R-CA-03 gives it for an answer received now, from the Expires and Date of the 204 and
 * never earlier than the product minimum and the floor. A stored entry keeps its body, status,
 * Last-Modified and the rest of its fields, and only its next allowed time changes. A URL with no
 * entry gets one with no body, which keeps the timing, as after a 502 (R-ER-14).
 */
export function noContentAnswer(
	staticData: Record<string, unknown>,
	url: string,
	options: { headers: Record<string, unknown>; receivedAt: number; minimumMs: number },
): void {
	const responses = responsesOf(staticData);
	const nextAllowedAt = nextAllowedTime({
		receivedAt: options.receivedAt,
		expires: rawHeader(options.headers, 'expires'),
		date: rawHeader(options.headers, 'date'),
		minimumMs: options.minimumMs,
	});
	const current = responses[url];
	if (current !== undefined) {
		current.nextAllowedAt = nextAllowedAt;
	} else {
		responses[url] = {
			url,
			body: null,
			status: 204,
			lastModified: null,
			expires: null,
			date: null,
			fetchedAt: options.receivedAt,
			receivedAt: options.receivedAt,
			revalidatedAt: null,
			nextAllowedAt,
			usedAt: options.receivedAt,
			bodyBytes: 0,
		};
	}
	enforceLimits(responses);
	staticData[storeKey] = responses;
}

/** Marks the stored body of a URL as used at `now`, so that it is removed after the others (R-CA-12). */
export function touchStored(staticData: Record<string, unknown>, url: string, now: number): void {
	const entry = responsesOf(staticData)[url];
	if (entry !== undefined) {
		entry.usedAt = now;
	}
}

/** Pauses every request of the node until `until`, in milliseconds since 1970 (R-ER-13). */
export function pauseRequests(staticData: Record<string, unknown>, until: number): void {
	staticData[pauseKey] = until;
}

/** The time until which the node is paused, or undefined when no pause was set (R-ER-13). */
export function pausedUntil(staticData: Record<string, unknown>): number | undefined {
	const value = staticData[pauseKey];
	return typeof value === 'number' ? value : undefined;
}

/**
 * A time in milliseconds since 1970 as the messages give it, `YYYY-MM-DDTHH:MM:SSZ`, rounded up to
 * the next whole second so that a retry at the time named is not refused again (R-ER-13, R-ER-14).
 */
export function allowedAtText(ms: number): string {
	return `${new Date(Math.ceil(ms / 1000) * 1000).toISOString().slice(0, 19)}Z`;
}

/** The entry of one normalised URL as a copy, or undefined when the store has none (R-CA-01). */
export function storedEntry(staticData: unknown, url: string): StoredResponse | undefined {
	if (staticData === null || typeof staticData !== 'object') {
		return undefined;
	}
	const entry = responsesOf(staticData as Record<string, unknown>)[url];
	return entry === undefined ? undefined : structuredClone(entry);
}

/**
 * The entries in the static data of a node, one object per entry, in any order. The argument is
 * not changed, and each object is a copy.
 */
export function storedEntries(staticData: unknown): StoredResponse[] {
	if (staticData === null || typeof staticData !== 'object') {
		return [];
	}
	return Object.values(responsesOf(staticData as Record<string, unknown>)).map((entry) =>
		structuredClone(entry),
	);
}
