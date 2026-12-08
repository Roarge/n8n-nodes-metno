// Maps a failing status from MET Norway to the error that the node throws (R-ER-01 to R-ER-07).
// An error is an API error, a NodeApiError, because it reports a response from MET. Its failure
// cause is declared with the `failure` option, which n8n 3.37 and later read. The classes and
// causes are chosen as docs/decisions/ROA-21.md records.

import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import type { Failure, INode, JsonObject } from 'n8n-workflow';

/**
 * The input error for a redirect that the node does not follow, or an HTML answer to a successful
 * request (R-ER-08). The node asked for a path that MET does not serve, which the package can fix.
 */
export function unrecognisedPathError(node: INode, itemIndex?: number): NodeOperationError {
	return new NodeOperationError(node, 'MET Norway does not recognise the request path', {
		description:
			'The node asked MET Norway for a path that MET does not serve, or MET sent a redirect or a web page instead of data. ' +
			'Update the n8n-nodes-metno package to its latest version. If the problem remains, MET Norway may have changed its API.',
		failure: { cause: 'configuration-invalid' },
		itemIndex,
	});
}

/**
 * The API error for a 200 or 203 body that cannot be read, such as one cut off part way (R-ER-09).
 * The answer came from MET, so it is an API error, and the service may be disrupted.
 */
export function unreadableResponseError(node: INode, itemIndex?: number): NodeApiError {
	return new NodeApiError(node, {} as JsonObject, {
		message: 'MET Norway sent a response that could not be read',
		description:
			'The answer from MET was cut off or is not valid JSON, so no values are given. The service may be disrupted. Try again later.',
		failure: { cause: 'temporarily-unavailable' },
		itemIndex,
	});
}

/** A response from MET as the transport gives it: the status, the headers and the body as read. */
export interface MetFailingResponse {
	statusCode: number;
	headers: Record<string, unknown>;
	body: unknown;
}

/**
 * Whether a failing status means MET asks the client to stop (R-ER-12). After such a status the
 * node sends no further request in the execution.
 */
export function stopsRequests(statusCode: number): boolean {
	return statusCode === 403 || statusCode === 429;
}

/**
 * Builds the API error for a failing status. `resource` is the display name of the resource, as
 * the 422 message names it. `coverage` is the area a resource covers, if it does not cover the
 * whole globe; Forecast gives none, so its 422 description holds only MET's own line.
 */
export function statusError(
	node: INode,
	response: MetFailingResponse,
	options: { resource: string; coverage?: string; itemIndex?: number },
): NodeApiError {
	const status = response.statusCode;
	const lines = bodyLines(response.body);
	const explanation = lines[1] ?? lines[0] ?? '';
	const errorClass = headerText(response.headers, 'x-errorclass');

	let message: string;
	let description: string;
	let failure: Failure | undefined;

	switch (status) {
		case 400:
			message = 'MET Norway did not accept the request parameters';
			description = explanation;
			failure = { cause: 'configuration-invalid' };
			break;
		case 403:
			message = 'MET Norway refused the request';
			description =
				'MET Norway refuses requests whose User-Agent does not identify the application. ' +
				'Check the Contact field in the MET Norway Weather API credential. ' +
				'Do not try again soon: MET Norway may block the requests for a while.';
			failure = { cause: 'credential-invalid' };
			break;
		case 404:
			message = 'MET Norway has no data for this request';
			description = explanation;
			break;
		case 422:
			message = `The location is outside the area covered by ${options.resource}`;
			description =
				options.coverage === undefined
					? explanation
					: `${explanation} ${options.resource} covers ${options.coverage}.`;
			failure = { cause: 'configuration-invalid' };
			break;
		case 429:
			message = 'MET Norway is limiting requests from this n8n instance';
			description =
				'MET Norway asks this n8n instance to slow down. Wait before running this again, ' +
				'and do not repeat the request at once.';
			failure = { cause: 'rate-limited' };
			break;
		case 502:
		case 503:
		case 504:
			message = 'MET Norway is temporarily unavailable';
			description = `${explanation} The service is down or overloaded. Try again later.`.trim();
			failure = { cause: 'temporarily-unavailable' };
			break;
		default: {
			message = `MET Norway answered with status ${status}`;
			const details = lines.length > 1 ? lines.slice(1).join(' ') : (lines[0] ?? '');
			description = [details, errorClass === '' ? '' : `X-ErrorClass: ${errorClass}`]
				.filter((part) => part !== '')
				.join('. ');
		}
	}

	return new NodeApiError(node, {} as JsonObject, {
		message,
		description: description === '' ? undefined : description,
		httpCode: String(status),
		failure,
		itemIndex: options.itemIndex,
	});
}

// The non-empty lines of a text body, each trimmed of spaces. A body that is not text has none.
function bodyLines(body: unknown): string[] {
	const text = typeof body === 'string' ? body : '';
	return text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line !== '');
}

// A header's value as sent, trimmed, with the name matched without regard to case.
function headerText(headers: Record<string, unknown>, name: string): string {
	const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name);
	const value = key === undefined ? undefined : headers[key];
	return typeof value === 'string' ? value.trim() : '';
}

// An instant as the messages write it, such as 2026-12-03T12:30:00Z (ROA-28).
function instantText(ms: number): string {
	return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * The input error for a request that comes before the time MET allows it, when no body is kept
 * for it (R-CA-06, ROA-28). It says when the request is allowed again.
 */
export function repeatTooSoonError(node: INode, allowedAt: number, itemIndex?: number): NodeOperationError {
	return new NodeOperationError(node, `MET Norway allows this request again at ${instantText(allowedAt)}`, {
		itemIndex,
	});
}

/**
 * The input error for a request that comes while the node is paused after a 429 (R-ER-13, ROA-28),
 * when no body is kept for it.
 */
export function pausedError(node: INode, pausedAt: number, itemIndex?: number): NodeOperationError {
	return new NodeOperationError(node, `Requests to MET Norway are paused until ${instantText(pausedAt)}`, {
		itemIndex,
	});
}
