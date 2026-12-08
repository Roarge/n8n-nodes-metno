// Builds the `source` object of each output item (R-OUT-04, R-OUT-05, R-OUT-06). The times come
// from the receipt of MET's answer and from its Expires and Last-Modified headers. The credit is
// the one R-OUT-05 names. A Forecast item holds no derived field, so its source holds neither
// `derived` nor `derivedNote`.

/** The credit and licence link that go with the data (R-OUT-05). */
export const creditSource = {
	attribution: 'Data from MET Norway',
	licenceUrl: 'https://api.met.no/license_data.html',
};

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// An HTTP date as RFC 7231 gives it, always in GMT: `Thu, 03 Dec 2026 21:48:52 GMT`.
const httpDatePattern = /^[A-Za-z]{3}, ([0-9]{2}) ([A-Za-z]{3}) ([0-9]{4}) ([0-9]{2}):([0-9]{2}):([0-9]{2}) GMT$/;

/**
 * Turns an HTTP date header into an ISO 8601 UTC string without fractions, such as
 * `2026-12-03T21:48:52Z`. Gives null when the header is missing or is not an HTTP date.
 */
export function httpDateToIso(value: unknown): string | null {
	if (typeof value !== 'string') {
		return null;
	}
	const match = httpDatePattern.exec(value.trim());
	if (match === null) {
		return null;
	}
	const [, day, monthName, year, hours, minutes, seconds] = match;
	const month = monthNames.findIndex((name) => name.toLowerCase() === String(monthName).toLowerCase());
	if (month < 0) {
		return null;
	}
	const milliseconds = Date.UTC(Number(year), month, Number(day), Number(hours), Number(minutes), Number(seconds));
	const date = new Date(milliseconds);
	// Rejects a day that the month does not have, such as 31 February, which Date.UTC would roll over.
	if (Number.isNaN(milliseconds) || date.getUTCDate() !== Number(day)) {
		return null;
	}
	return date.toISOString().replace('.000Z', 'Z');
}

// The value of a header, found without regard to case. Gives undefined when it is absent.
function headerNamed(headers: Record<string, unknown>, name: string): unknown {
	const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name);
	return key === undefined ? undefined : headers[key];
}

/**
 * Returns the `source` of a Forecast item. `receivedAt` is the time, in milliseconds since 1970,
 * at which MET's answer was received, and becomes `fetchedAt`. For a fresh answer `revalidatedAt`
 * is null and `fromStore` false. For a body served from the store, `fromStore` is true and
 * `revalidatedAt` is the time of its last 304 in milliseconds since 1970, or null when it has none
 * (R-OUT-04, R-CA-08). `receivedAt` is then the time the body was first fetched.
 */
export function buildSource(options: {
	receivedAt: number;
	headers: Record<string, unknown>;
	product: string;
	fromStore?: boolean;
	revalidatedAt?: number | null;
}): Record<string, unknown> {
	const revalidatedAt = options.revalidatedAt ?? null;
	return {
		fetchedAt: new Date(options.receivedAt).toISOString(),
		revalidatedAt: revalidatedAt === null ? null : new Date(revalidatedAt).toISOString(),
		expires: httpDateToIso(headerNamed(options.headers, 'expires')),
		lastModified: httpDateToIso(headerNamed(options.headers, 'last-modified')),
		fromStore: options.fromStore === true,
		product: options.product,
		...creditSource,
	};
}

/** The warning that a 203 answer adds to the source of its items (R-ER-10). */
export const deprecatedWarning = 'MET Norway marks this product version as deprecated or in beta.';

/**
 * Returns the source with `warning` added when MET answered with 203 (R-ER-10). Any other status
 * gives the source unchanged, with no warning key.
 */
export function withStatusWarning(source: Record<string, unknown>, statusCode: number): Record<string, unknown> {
	return statusCode === 203 ? { ...source, warning: deprecatedWarning } : source;
}

/** The note that goes with the derived fields of an item (R-OUT-06). */
export const derivedNote =
	'Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway.';

/**
 * The `source` of a simplified Sun or Moon item, built from the Forecast-style source of the answer
 * (R-OUT-06). Each such item holds `timeUtc`, which the node derives, so the source lists it in
 * `derived` and carries the note that goes with it. A raw item holds MET's body unchanged, so it
 * gets no derived field.
 */
export function sunMoonItemSource(source: Record<string, unknown>, item?: Record<string, unknown>): Record<string, unknown> {
	return sourceWithDerived(source, ['timeUtc'], item);
}

/**
 * The `source` of a simplified Ocean Forecast item, built from the Forecast-style source of the
 * answer (R-OUT-06). Each such item holds `snapped`, which the node derives, whether it is true or
 * false, so the source lists it in `derived` and carries the note. Given the item, the source names
 * `snapped` only when the item holds it.
 */
export function oceanItemSource(source: Record<string, unknown>, item?: Record<string, unknown>): Record<string, unknown> {
	return sourceWithDerived(source, ['snapped'], item);
}

// The source of an item that names the derived fields it holds. A Selected Fields item that left a
// derived field out names neither it nor the note (R-OUT-03, R-OUT-06). Without an item, every
// candidate is named, as a simplified item holds all of them.
function sourceWithDerived(
	source: Record<string, unknown>,
	candidates: readonly string[],
	item?: Record<string, unknown>,
): Record<string, unknown> {
	const derived = candidates.filter((name) => item === undefined || Object.prototype.hasOwnProperty.call(item, name));
	return derived.length === 0 ? { ...source } : { ...source, derived, derivedNote };
}
