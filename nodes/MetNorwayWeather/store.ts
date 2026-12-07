// The store of MET's last answers, kept in the workflow static data of each node (R-CA-01 to
// R-CA-05, R-CA-11). One entry per normalised request URL holds the body, status, headers and
// timing of the last 200 or 203 answer, and the time before which the node must not ask again.
// Everything kept is a JSON value, so the static data survives a save and a load unchanged.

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

// Key of the store inside the static data of a node. Its value maps each normalised URL to its entry.
const storeKey = 'responses';

/** The fields of one stored entry (see docs/decisions/ROA-25.md). */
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

/** Records an entry in the static data of a node, replacing the one with the same URL (R-CA-11). */
export function storeResponse(staticData: Record<string, unknown>, entry: StoredResponse): void {
	const current = staticData[storeKey];
	const responses: Record<string, unknown> =
		current !== null && typeof current === 'object' && !Array.isArray(current)
			? (current as Record<string, unknown>)
			: {};
	responses[entry.url] = structuredClone(entry);
	staticData[storeKey] = responses;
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
