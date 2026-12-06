// Unit tests for the conditional request and the 304 revalidation of a stored entry (R-CA-07,
// R-CA-08). The acceptance tests of ROA-26 cover the node end to end; these cover the modules.

import { describe, expect, it } from 'vitest';
import type { IHttpRequestOptions, IN8nHttpFullResponse } from 'n8n-workflow';

const storeModule = '../nodes/MetNorwayWeather/store.ts';
const transportModule = '../nodes/MetNorwayWeather/transport.ts';

interface StoreModule {
	revalidatedEntry: (
		entry: Record<string, unknown>,
		options: { headers: Record<string, unknown>; receivedAt: number; minimumMs: number },
	) => Record<string, unknown>;
}

interface TransportModule {
	createSpacedRequest: (
		send: (options: IHttpRequestOptions) => Promise<IN8nHttpFullResponse>,
	) => (
		path: string,
		contact: string,
		ifModifiedSince?: string,
	) => Promise<{ statusCode: number; headers: Record<string, unknown>; body: unknown }>;
}

const minuteMs = 60 * 1000;

describe('Revalidation of a stored entry (R-CA-08)', () => {
	// The worked example of R-CA-08: a 304 for Oslo received at 21:03:28 with Expires 21:03:03
	// and Date 21:03:28 gives 21:33:28, the 30-minute Forecast minimum.
	it('keeps the body, status, Last-Modified and fetchedAt, and takes the timing of the 304', async () => {
		const store = (await import(storeModule)) as StoreModule;
		const receivedAt = Date.parse('2026-12-03T21:03:28Z');
		const entry = {
			url: 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=59.9139&lon=10.7522&altitude=10',
			body: { type: 'Feature' },
			status: 200,
			lastModified: 'Thu, 03 Dec 2026 20:00:00 GMT',
			expires: 'Thu, 03 Dec 2026 20:30:00 GMT',
			date: 'Thu, 03 Dec 2026 20:00:00 GMT',
			fetchedAt: Date.parse('2026-12-03T20:00:00Z'),
			receivedAt: Date.parse('2026-12-03T20:00:00Z'),
			revalidatedAt: null,
			nextAllowedAt: Date.parse('2026-12-03T20:30:00Z'),
		};
		const updated = store.revalidatedEntry(entry, {
			headers: { date: 'Thu, 03 Dec 2026 21:03:28 GMT', expires: 'Thu, 03 Dec 2026 21:03:03 GMT' },
			receivedAt,
			minimumMs: 30 * minuteMs,
		});

		expect(updated.body).toStrictEqual({ type: 'Feature' });
		expect(updated.status).toBe(200);
		expect(updated.lastModified).toBe('Thu, 03 Dec 2026 20:00:00 GMT');
		expect(updated.fetchedAt).toBe(Date.parse('2026-12-03T20:00:00Z'));
		expect(updated.expires).toBe('Thu, 03 Dec 2026 21:03:03 GMT');
		expect(updated.date).toBe('Thu, 03 Dec 2026 21:03:28 GMT');
		expect(updated.receivedAt).toBe(receivedAt);
		expect(updated.revalidatedAt).toBe(receivedAt);
		expect(updated.nextAllowedAt).toBe(Date.parse('2026-12-03T21:33:28Z'));
	});
});

describe('Conditional request (R-CA-07)', () => {
	it('sends If-Modified-Since byte for byte when it is given, and no such header otherwise', async () => {
		const transport = (await import(transportModule)) as TransportModule;
		const sent: IHttpRequestOptions[] = [];
		const send = async (options: IHttpRequestOptions): Promise<IN8nHttpFullResponse> => {
			sent.push(options);
			return {
				statusCode: 200,
				headers: {},
				body: Buffer.from('{}'),
			} as unknown as IN8nHttpFullResponse;
		};
		const request = transport.createSpacedRequest(send);
		const contact = 'https://vaerlogg.no/kontakt';
		const value = 'Thursday, 03-Dec-26 21:18:28 GMT';

		await request('/locationforecast/2.0/compact?lat=60.3913&lon=5.3221', contact, value);
		await request('/locationforecast/2.0/compact?lat=60.3913&lon=5.3221', contact);

		const withHeader = sent[0]?.headers as Record<string, unknown>;
		expect(withHeader['If-Modified-Since']).toBe(value);
		const without = sent[1]?.headers as Record<string, unknown>;
		expect(Object.keys(without).some((name) => name.toLowerCase() === 'if-modified-since')).toBe(false);
	});
});
