// Unit tests for the unsupported Content-Encoding of an answer (R-ER-09, R-ER-11, ROA-97). The
// transport throws for it, with the message the node has always given and the status and headers
// of the answer, so that the node can apply the status to it and the alert trigger still fails.
import type { IHttpRequestOptions, IN8nHttpFullResponse } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	UnsupportedEncodingError,
	createSpacedRequest,
} from '../nodes/MetNorwayWeather/transport.ts';

const contact = 'https://vaerlogg.no/kontakt';
const path = '/locationforecast/2.0/compact?lat=60.3913&lon=5.3221';

function sendWith(statusCode: number, headers: Record<string, string>, body: Buffer) {
	return vi.fn(
		async () =>
			({ statusCode, statusMessage: '', headers, body }) as unknown as IN8nHttpFullResponse,
	);
}

describe('transport and an unsupported Content-Encoding', () => {
	it('throws the message with the status and headers of the answer (ROA-97)', async () => {
		const send = sendWith(429, { 'content-encoding': 'br' }, Buffer.from('{"a":1}'));
		const request = createSpacedRequest(send as unknown as (options: IHttpRequestOptions) => Promise<IN8nHttpFullResponse>);
		const error = await request(path, contact).catch((caught: unknown) => caught);
		expect(error).toBeInstanceOf(UnsupportedEncodingError);
		expect((error as Error).message).toBe(
			'The answer from MET Norway uses an unsupported Content-Encoding: br',
		);
		const failed = error as UnsupportedEncodingError;
		expect(failed.statusCode).toBe(429);
		expect(failed.headers).toStrictEqual({ 'content-encoding': 'br' });
		expect(typeof failed.receivedAt).toBe('number');
	});

	it('still throws for the alert trigger, which reads no encodingError (ROA-97)', async () => {
		const send = sendWith(200, { 'content-encoding': 'br' }, Buffer.from('{"a":1}'));
		const request = createSpacedRequest(send as unknown as (options: IHttpRequestOptions) => Promise<IN8nHttpFullResponse>);
		await expect(request(path, contact)).rejects.toThrow(
			'The answer from MET Norway uses an unsupported Content-Encoding: br',
		);
	});

	it('passes an empty body with an unsupported encoding as empty, as before (R-REQ-02)', async () => {
		const send = sendWith(304, { 'content-encoding': 'br' }, Buffer.alloc(0));
		const request = createSpacedRequest(send as unknown as (options: IHttpRequestOptions) => Promise<IN8nHttpFullResponse>);
		const response = await request(path, contact);
		expect(response.statusCode).toBe(304);
		expect(response.body).toBe('');
	});
});
