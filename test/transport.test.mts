import type { IHttpRequestOptions, IN8nHttpFullResponse } from 'n8n-workflow';
// Unit tests for nodes/MetNorwayWeather/transport.ts (R-REQ-01, R-REQ-02, R-REQ-04, R-REQ-05).
// The acceptance scenarios of ROA-8 cover the issue's examples; these tests pin the details the
// scenarios do not reach: the decoding of each Content-Encoding, the spacing after a failing
// answer, and the single send after each kind of outcome.
import { deflateRawSync, deflateSync, gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildUserAgent } from '../credentials/userAgent.ts';
import { createMetRequester, createSpacedRequest } from '../nodes/MetNorwayWeather/transport.ts';

const contact = 'https://vaerlogg.no/kontakt';
const base = 'https://api.met.no/weatherapi';
const path = '/locationforecast/2.0/compact?lat=60.3913&lon=5.3221';

interface Reply {
	statusCode?: number;
	headers?: Record<string, string>;
	body?: Buffer;
	delayMs?: number;
	fault?: string;
}

// A fake of n8n's HTTP helper that answers each call with the next reply, then with the last one.
function fakeSend(replies: Reply[]) {
	const starts: number[] = [];
	const calls: IHttpRequestOptions[] = [];
	let open = 0;
	let mostOpen = 0;
	const send = vi.fn((options: IHttpRequestOptions) => {
		const index = calls.length;
		calls.push(options);
		starts.push(Date.now());
		open += 1;
		mostOpen = Math.max(mostOpen, open);
		const reply = replies[Math.min(index, replies.length - 1)] as Reply;
		return new Promise<IN8nHttpFullResponse>((resolve, reject) => {
			setTimeout(() => {
				open -= 1;
				if (reply.fault !== undefined) {
					reject(Object.assign(new Error(reply.fault), { code: reply.fault }));
					return;
				}
				resolve({
					statusCode: reply.statusCode ?? 200,
					statusMessage: '',
					headers: reply.headers ?? {},
					body: reply.body ?? Buffer.alloc(0),
				} as unknown as IN8nHttpFullResponse);
			}, reply.delayMs ?? 0);
		});
	});
	return { send, calls, starts, mostOpen: () => mostOpen };
}

describe('createMetRequester', () => {
	beforeEach(() => {
		vi.useFakeTimers({
			now: 0,
			toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
		});
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('sends one GET to the HTTPS base with the agreed headers and no base URL or query', async () => {
		const fake = fakeSend([{ headers: { 'content-type': 'application/json' }, body: Buffer.from('{}') }]);
		const request = createMetRequester(fake.send, contact);
		const pending = request(path);
		await vi.runAllTimersAsync();
		await pending;

		expect(fake.send).toHaveBeenCalledTimes(1);
		const options: Record<string, unknown> = { ...fake.calls[0] };
		expect(options.url).toBe(base + path);
		expect(options.method).toBe('GET');
		expect(options.baseURL).toBeUndefined();
		expect(options.qs).toBeUndefined();
		expect(options.headers).toEqual({
			'Accept-Encoding': 'gzip, deflate',
			'User-Agent': buildUserAgent(contact),
		});
	});

	it('decodes a gzip body and parses it as JSON when the type is application/json', async () => {
		const json = '{"a":[1,2,3]}';
		const fake = fakeSend([
			{
				headers: { 'content-type': 'application/json; charset=utf-8', 'content-encoding': 'gzip' },
				body: gzipSync(Buffer.from(json)),
			},
		]);
		const pending = createMetRequester(fake.send, contact)(path);
		await vi.runAllTimersAsync();
		expect((await pending).body).toEqual({ a: [1, 2, 3] });
	});

	it('decodes a deflate body', async () => {
		const fake = fakeSend([
			{
				headers: { 'content-type': 'text/plain', 'content-encoding': 'deflate' },
				body: deflateSync(Buffer.from('hello')),
			},
		]);
		const pending = createMetRequester(fake.send, contact)(path);
		await vi.runAllTimersAsync();
		expect((await pending).body).toBe('hello');
	});

	it('decodes a deflate body that has no zlib header', async () => {
		const fake = fakeSend([
			{
				headers: { 'content-type': 'text/plain', 'content-encoding': 'deflate' },
				body: deflateRawSync(Buffer.from('raw')),
			},
		]);
		const pending = createMetRequester(fake.send, contact)(path);
		await vi.runAllTimersAsync();
		expect((await pending).body).toBe('raw');
	});

	it('passes on an empty body as empty whatever its gzip or deflate encoding (R-REQ-02)', async () => {
		for (const encoding of ['gzip', 'deflate']) {
			const fake = fakeSend([
				{
					statusCode: 304,
					headers: { 'content-type': 'application/json', 'content-encoding': encoding },
					body: Buffer.alloc(0),
				},
			]);
			const pending = createMetRequester(fake.send, contact)(path);
			await vi.runAllTimersAsync();
			expect(await pending).toMatchObject({ statusCode: 304, body: '', unreadable: false });
		}
	});

	it('flags a body that cannot be decoded as unreadable, without throwing (R-ER-09)', async () => {
		const corruptGzip = Buffer.concat([
			Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03]),
			Buffer.alloc(64, 0xff),
		]);
		const cutGzip = gzipSync(Buffer.from('{"alerts": []}'.repeat(100))).subarray(0, 40);
		const corruptDeflate = Buffer.concat([Buffer.from([0x78, 0x9c]), Buffer.alloc(64, 0xff)]);
		const cases: Array<[string, Buffer]> = [
			['gzip', corruptGzip],
			['gzip', cutGzip],
			['deflate', corruptDeflate],
		];
		for (const [encoding, body] of cases) {
			const fake = fakeSend([
				{
					headers: { 'content-type': 'application/json', 'content-encoding': encoding },
					body,
				},
			]);
			const pending = createMetRequester(fake.send, contact)(path);
			await vi.runAllTimersAsync();
			expect(await pending).toMatchObject({ statusCode: 200, body: '', unreadable: true });
			expect(fake.send).toHaveBeenCalledTimes(1);
		}
	});

	it('flags a JSON body of white space as unreadable, but leaves a body with no bytes unread (R-ER-09, R-OUT-10)', async () => {
		for (const text of [' ', '\n', ' \r\n\t ']) {
			const fake = fakeSend([
				{ headers: { 'content-type': 'application/json;charset=UTF-8' }, body: Buffer.from(text) },
			]);
			const pending = createMetRequester(fake.send, contact)(path);
			await vi.runAllTimersAsync();
			expect(await pending).toMatchObject({ statusCode: 200, body: text, unreadable: true });
			expect(fake.send).toHaveBeenCalledTimes(1);
		}
		const empty = fakeSend([{ headers: { 'content-type': 'application/json' }, body: Buffer.alloc(0) }]);
		const pending = createMetRequester(empty.send, contact)(path);
		await vi.runAllTimersAsync();
		expect(await pending).toMatchObject({ statusCode: 200, body: '', unreadable: false });
	});

	it('reads an unencoded text body as UTF-8 and keeps its leading space', async () => {
		const fake = fakeSend([
			{ headers: { 'content-type': 'text/plain;charset=UTF-8' }, body: Buffer.from(' MET - PROGNOSER\nø\n') },
		]);
		const pending = createMetRequester(fake.send, contact)(path);
		await vi.runAllTimersAsync();
		expect((await pending).body).toBe(' MET - PROGNOSER\nø\n');
	});

	it('returns the status of a failing answer without throwing', async () => {
		const fake = fakeSend([{ statusCode: 503, headers: { 'content-length': '0' }, body: Buffer.alloc(0) }]);
		const pending = createMetRequester(fake.send, contact)(path);
		await vi.runAllTimersAsync();
		expect(await pending).toMatchObject({ statusCode: 503, body: '' });
	});

	it('starts the next request 200 ms after the start of the one before, never overlapping', async () => {
		const fake = fakeSend([{ delayMs: 700, headers: { 'content-type': 'application/json' }, body: Buffer.from('{}') }]);
		const request = createMetRequester(fake.send, contact);
		const first = request(path);
		const second = request(path + '&x=1');
		await vi.runAllTimersAsync();
		await Promise.all([first, second]);

		expect(fake.starts).toEqual([0, 700]);
		expect(fake.mostOpen()).toBe(1);
	});

	it('keeps the spacing after a connection reset', async () => {
		const fake = fakeSend([{ delayMs: 30, fault: 'ECONNRESET' }, { delayMs: 10, headers: {}, body: Buffer.alloc(0) }]);
		const request = createMetRequester(fake.send, contact);
		const first = request(path).catch((error: unknown) => error);
		const second = request(path + '&x=1');
		await vi.runAllTimersAsync();
		await Promise.all([first, second]);

		expect(fake.starts[1]).toBeGreaterThanOrEqual(200);
	});

	it('does not send a request again after a failing status or a fault', async () => {
		for (const reply of [
			{ statusCode: 429, headers: {}, body: Buffer.alloc(0) },
			{ statusCode: 500, headers: {}, body: Buffer.alloc(0) },
			{ fault: 'ECONNREFUSED' },
		] satisfies Reply[]) {
			const fake = fakeSend([reply]);
			const pending = createMetRequester(fake.send, contact)(path).catch(() => undefined);
			await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
			await pending;
			expect(fake.send).toHaveBeenCalledTimes(1);
		}
	});

	it('starts a new execution without waiting for the previous one', async () => {
		const fake = fakeSend([{ headers: {}, body: Buffer.alloc(0) }]);
		const pending = createMetRequester(fake.send, contact)(path);
		await vi.runAllTimersAsync();
		await pending;
		const next = createMetRequester(fake.send, contact)(path);
		await vi.runAllTimersAsync();
		await next;

		expect(fake.starts).toEqual([0, 0]);
	});

	it('spaces requests of one execution 200 ms apart across different input items', async () => {
		const fake = fakeSend([{ headers: {}, body: Buffer.alloc(0) }]);
		const request = createSpacedRequest(fake.send);
		const first = request(path, contact);
		const second = request(path + '&x=1', contact);
		await vi.runAllTimersAsync();
		await Promise.all([first, second]);

		expect(fake.starts).toEqual([0, 200]);
	});
});
