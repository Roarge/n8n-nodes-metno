// Sends the requests of one execution to MET Norway (R-REQ-01, R-REQ-02, R-REQ-04, R-REQ-05).
// Every request is a GET to the HTTPS base, carries the gzip offer and the User-Agent, and is
// read whether MET compressed the body or not. Requests of one execution never overlap and start
// at least 200 ms apart. A request is never sent again by this module, whatever the outcome.

import { sleep } from 'n8n-workflow';
import type { IHttpRequestOptions, IN8nHttpFullResponse } from 'n8n-workflow';
import { buildUserAgent } from '../../credentials/userAgent';

const metBase = 'https://api.met.no/weatherapi';

// Least time between the start of one request and the start of the next (R-REQ-04). It keeps one
// node at a quarter of MET's limit of 20 requests a second.
const minimumStartGapMs = 200;

/** What a request gives back: the status, the headers and the body as read. */
export interface MetResponse {
	statusCode: number;
	headers: Record<string, unknown>;
	body: unknown;
	/** The time, in milliseconds since 1970, at which the answer was received (R-OUT-04). */
	receivedAt: number;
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
): (path: string, contact: string) => Promise<MetResponse> {
	let queue: Promise<unknown> = Promise.resolve();
	let lastStart: number | undefined;

	return (path: string, contact: string) => {
		const result = queue.then(async () => {
			if (lastStart !== undefined) {
				const wait = lastStart + minimumStartGapMs - Date.now();
				if (wait > 0) {
					await sleep(wait);
				}
			}
			lastStart = Date.now();
			return sendOnce(send, path, contact);
		});
		// The next request waits for this one to finish, whether it succeeded or failed.
		queue = result.then(
			() => undefined,
			() => undefined,
		);
		return result;
	};
}

async function sendOnce(send: Send, path: string, contact: string): Promise<MetResponse> {
	const response = await send({
		url: metBase + path,
		method: 'GET',
		headers: {
			'Accept-Encoding': 'gzip, deflate',
			'User-Agent': buildUserAgent(contact),
		},
		encoding: 'arraybuffer',
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	});
	// Taken as soon as the answer has arrived, before its body is read (R-OUT-04).
	const receivedAt = Date.now();

	const headers = response.headers as Record<string, unknown>;
	const bytes = await decode(toBuffer(response.body), headerValue(headers, 'content-encoding'));
	const text = bytes.toString('utf8');
	const body = isJson(headerValue(headers, 'content-type')) ? (JSON.parse(text) as unknown) : text;

	return { statusCode: response.statusCode, headers, body, receivedAt };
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
async function decode(bytes: Buffer, encoding: string): Promise<Buffer> {
	switch (encoding) {
		case '':
		case 'identity':
			return bytes;
		case 'gzip':
		case 'x-gzip':
			return inflate(bytes, 'gzip');
		case 'deflate':
			// Most servers send the zlib format; some send the raw deflate stream.
			try {
				return await inflate(bytes, 'deflate');
			} catch {
				return await inflate(bytes, 'deflate-raw');
			}
		default:
			throw new Error(`The answer from MET Norway uses an unsupported Content-Encoding: ${encoding}`);
	}
}

async function inflate(bytes: Buffer, format: 'gzip' | 'deflate' | 'deflate-raw'): Promise<Buffer> {
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
	return Buffer.from(await new Response(stream).arrayBuffer());
}

function isJson(contentType: string): boolean {
	return contentType.split(';')[0]?.trim() === 'application/json';
}
