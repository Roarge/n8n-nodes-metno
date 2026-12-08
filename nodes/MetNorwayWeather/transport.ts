// Sends the requests of one execution to MET Norway (R-REQ-01, R-REQ-02, R-REQ-04, R-REQ-05).
// Every request is a GET to the HTTPS base, carries the gzip offer and the User-Agent, and is
// read whether MET compressed the body or not. Requests of one execution never overlap and start
// at least 200 ms apart. A request is never sent again by this module, whatever the outcome.

import { sleep } from 'n8n-workflow';
import type { IHttpRequestOptions, IN8nHttpFullResponse } from 'n8n-workflow';
import { buildUserAgent } from '../../credentials/userAgent';

export const metBase = 'https://api.met.no/weatherapi';

// Least time between the start of one request and the start of the next (R-REQ-04). It keeps one
// node at a quarter of MET's limit of 20 requests a second.
const minimumStartGapMs = 200;

// Statuses that give a redirect the node may follow (R-REQ-06). It needs a Location header too.
const redirectStatuses = [301, 302, 303, 307, 308];

// Most redirects followed for one request (R-REQ-06). A fourth redirect is refused.
const maxRedirects = 3;

/**
 * Raised for an answer whose body has a Content-Encoding the node does not read (ROA-97). It keeps
 * the status, the headers and the time of the answer, so that the node can apply the answer's
 * status to it. Other callers, such as the alert trigger, see it as a plain failure.
 */
export class UnsupportedEncodingError extends Error {
	constructor(
		readonly encoding: string,
		readonly statusCode: number,
		readonly headers: Record<string, unknown>,
		readonly receivedAt: number,
	) {
		super(`The answer from MET Norway uses an unsupported Content-Encoding: ${encoding}`);
		this.name = 'UnsupportedEncodingError';
	}
}

/** What a request gives back: the status, the headers and the body as read. */
export interface MetResponse {
	statusCode: number;
	headers: Record<string, unknown>;
	body: unknown;
	/** The time, in milliseconds since 1970, at which the answer was received (R-OUT-04). */
	receivedAt: number;
	/** True when MET redirected and the node does not follow the redirect (R-REQ-06, R-ER-08). */
	redirectRefused?: boolean;
	/** True when the answer is an HTML page (R-ER-08). */
	html?: boolean;
	/** True when the body is non-empty JSON that does not parse (R-ER-09). */
	unreadable?: boolean;
	/**
	 * Set by the node, not by the transport, for an answer whose body has an unsupported
	 * Content-Encoding: the error the answer gives, with the answer's status (ROA-97).
	 */
	undecodable?: UnsupportedEncodingError;
}

type Send = (options: IHttpRequestOptions) => Promise<IN8nHttpFullResponse>;

/**
 * Returns a function that sends one request for `path` (the part of the URL after
 * `https://api.met.no/weatherapi`, starting with `/`, with its query already encoded) with the
 * User-Agent built from `contact`. The function is made for one execution: its requests run one
 * at a time and start at least 200 ms apart. The returned promise rejects only when the request
 * fails on the network; a failing status is returned in `statusCode` for the caller to report.
 */
export function createMetRequester(
	send: Send,
	contact: string,
): (path: string) => Promise<MetResponse> {
	const request = createSpacedRequest(send);
	return (path: string) => request(path, contact);
}

/**
 * Returns a function that sends one request for `path` with the User-Agent built from the
 * `contact` given with that call. Every call made on the same returned function shares one queue
 * and one spacing, so the requests of all input items of one execution run one at a time and
 * start at least 200 ms apart (R-REQ-04). The returned promise rejects only when the request
 * fails on the network; a failing status is returned in `statusCode` for the caller to report.
 */
export function createSpacedRequest(
	send: Send,
): (path: string, contact: string, ifModifiedSince?: string, expectJson?: boolean) => Promise<MetResponse> {
	let queue: Promise<unknown> = Promise.resolve();
	let lastStart: number | undefined;

	// Sends one GET to `url`, once the sends before it have finished and the spacing has passed.
	const sendSpaced = (
		url: string,
		contact: string,
		ifModifiedSince: string | undefined,
		expectJson: boolean,
	): Promise<MetResponse> => {
		const result = queue.then(async () => {
			if (lastStart !== undefined) {
				const wait = lastStart + minimumStartGapMs - Date.now();
				if (wait > 0) {
					await sleep(wait);
				}
			}
			lastStart = Date.now();
			return sendOnce(send, url, contact, ifModifiedSince, expectJson);
		});
		// The next send waits for this one to finish, whether it succeeded or failed.
		queue = result.then(
			() => undefined,
			() => undefined,
		);
		return result;
	};

	return async (path: string, contact: string, ifModifiedSince?: string, expectJson = false) => {
		let url = metBase + path;
		let redirects = 0;
		for (;;) {
			const response = await sendSpaced(url, contact, ifModifiedSince, expectJson);
			const location = redirectLocation(response.statusCode, response.headers);
			if (location === undefined) {
				return response;
			}
			const target = followableLocation(location, url);
			if (target === undefined || redirects >= maxRedirects) {
				return { ...response, redirectRefused: true };
			}
			redirects += 1;
			url = target;
		}
	};
}

/**
 * The address a redirect points to, if the node may follow it (R-REQ-06): it must be https, on
 * api.met.no with no port or credentials, under `/weatherapi/`, and its path must not end in
 * `/documentation`. `location` is resolved against `from`, the address that was requested.
 * Gives undefined when the redirect must not be followed.
 */
export function followableLocation(location: string, from: string): string | undefined {
	let target: URL;
	try {
		target = new URL(location, from);
	} catch {
		return undefined;
	}
	if (
		target.protocol !== 'https:' ||
		target.hostname !== 'api.met.no' ||
		target.port !== '' ||
		target.username !== '' ||
		target.password !== ''
	) {
		return undefined;
	}
	if (!target.pathname.startsWith('/weatherapi/')) {
		return undefined;
	}
	if (target.pathname.replace(/\/+$/, '').endsWith('/documentation')) {
		return undefined;
	}
	return target.href;
}

// The Location of a response that redirects, as sent. Gives undefined for any other response.
function redirectLocation(statusCode: number, headers: Record<string, unknown>): string | undefined {
	if (!redirectStatuses.includes(statusCode)) {
		return undefined;
	}
	const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === 'location');
	const value = key === undefined ? undefined : headers[key];
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

async function sendOnce(
	send: Send,
	url: string,
	contact: string,
	ifModifiedSince: string | undefined,
	expectJson: boolean,
): Promise<MetResponse> {
	const response = await send({
		url,
		method: 'GET',
		headers: {
			'Accept-Encoding': 'gzip, deflate',
			'User-Agent': buildUserAgent(contact),
			// Sent byte for byte as the stored Last-Modified was received (R-CA-07).
			...(ifModifiedSince === undefined ? {} : { 'If-Modified-Since': ifModifiedSince }),
		},
		encoding: 'arraybuffer',
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	});
	// Taken as soon as the answer has arrived, before its body is read (R-OUT-04).
	const receivedAt = Date.now();

	const headers = response.headers as Record<string, unknown>;
	const contentType = headerValue(headers, 'content-type');
	const decoded = await decode(toBuffer(response.body), headerValue(headers, 'content-encoding'), {
		statusCode: response.statusCode,
		headers,
		receivedAt,
	});
	// A body that cannot be decoded is unreadable, as one that is not JSON is (R-ER-09). The node
	// gives the unreadable answer for it, with or without Continue On Fail.
	if (decoded === undefined) {
		return {
			statusCode: response.statusCode,
			headers,
			body: '',
			receivedAt,
			html: isHtml(contentType),
			unreadable: true,
		};
	}
	const bytes = decoded;
	const text = bytes.toString('utf8');
	let body: unknown = text;
	let unreadable = false;
	// A body of a JSON operation is read as JSON whatever its content type, and a body that does not
	// parse is kept as text and flagged, so that the node reports it as unreadable (R-ER-09, ROA-78).
	// A body of white space is not JSON, so it is flagged too (ROA-82). Only a body with no bytes at
	// all is left unread, as R-OUT-10 gives it no items. Other operations read JSON only when the
	// content type says so.
	if ((expectJson || isJson(contentType)) && text !== '') {
		try {
			body = JSON.parse(text) as unknown;
		} catch {
			unreadable = true;
		}
	}

	return {
		statusCode: response.statusCode,
		headers,
		body,
		receivedAt,
		html: isHtml(contentType),
		unreadable,
	};
}

// The body may arrive as a Buffer, an ArrayBuffer or a string, depending on the helper.
function toBuffer(body: unknown): Buffer {
	if (Buffer.isBuffer(body)) {
		return body;
	}
	if (body instanceof ArrayBuffer) {
		return Buffer.from(body);
	}
	if (typeof body === 'string') {
		return Buffer.from(body, 'utf8');
	}
	throw new Error('The answer from MET Norway has no body that can be read');
}

// Headers are matched without regard to case. Returns '' when the header is absent.
function headerValue(headers: Record<string, unknown>, name: string): string {
	const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name);
	const value = key === undefined ? undefined : headers[key];
	return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

// Undoes the Content-Encoding that MET applied. An unencoded body is returned as it is. The web
// DecompressionStream does the work, so the node needs no import of a module that n8n Cloud refuses.
// Gives undefined when the body is not a stream in the format its encoding names (R-ER-09).
async function decode(
	bytes: Buffer,
	encoding: string,
	reply: { statusCode: number; headers: Record<string, unknown>; receivedAt: number },
): Promise<Buffer | undefined> {
	// An empty body has nothing to decode, whatever its Content-Encoding says (R-REQ-02). MET sends
	// one with a 304 and gzip encoding, and the decoder would fail on it.
	if (bytes.length === 0) {
		return bytes;
	}
	switch (encoding) {
		case '':
		case 'identity':
			return bytes;
		case 'gzip':
		case 'x-gzip':
			return inflate(bytes, 'gzip');
		case 'deflate':
			// Most servers send the zlib format; some send the raw deflate stream.
			return (await inflate(bytes, 'deflate')) ?? (await inflate(bytes, 'deflate-raw'));
		default:
			throw new UnsupportedEncodingError(encoding, reply.statusCode, reply.headers, reply.receivedAt);
	}
}

// Gives undefined when the bytes are not a stream in the format named. A corrupt or cut-off body
// makes DecompressionStream throw a TypeError with no message, so the failure is not rethrown.
async function inflate(bytes: Buffer, format: 'gzip' | 'deflate' | 'deflate-raw'): Promise<Buffer | undefined> {
	try {
		const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
		return Buffer.from(await new Response(stream).arrayBuffer());
	} catch {
		return undefined;
	}
}

function isJson(contentType: string): boolean {
	return contentType.split(';')[0]?.trim() === 'application/json';
}

// Whether a Content-Type names an HTML page, with or without parameters.
function isHtml(contentType: string): boolean {
	const type = contentType.split(';')[0]?.trim() ?? '';
	return type === 'text/html' || type === 'application/xhtml+xml';
}
