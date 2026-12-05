// Unit tests for the redirect, HTML and unreadable-body rules of nodes/MetNorwayWeather/transport.ts
// (R-REQ-06, R-ER-08, R-ER-09). The acceptance scenarios of ROA-22 cover the issue's examples; these
// tests pin the rules they do not reach.
import type { IHttpRequestOptions, IN8nHttpFullResponse } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { createSpacedRequest, followableLocation } from '../nodes/MetNorwayWeather/transport.ts';

const contact = 'https://vaerlogg.no/kontakt';
const path = '/locationforecast/2.0/compact?lat=60.3913&lon=5.3221';
const first = `https://api.met.no/weatherapi${path}`;

interface Reply {
	statusCode: number;
	headers?: Record<string, string>;
	body?: string;
}

// Answers the calls in order with the replies, then with the last one.
function fakeSend(replies: Reply[]) {
	const calls: IHttpRequestOptions[] = [];
	const send = vi.fn(async (options: IHttpRequestOptions) => {
		const reply = replies[Math.min(calls.length, replies.length - 1)] as Reply;
		calls.push(options);
		return {
			statusCode: reply.statusCode,
			statusMessage: '',
			headers: reply.headers ?? {},
			body: Buffer.from(reply.body ?? '', 'utf8'),
		} as unknown as IN8nHttpFullResponse;
	});
	return { send, calls };
}

const jsonHeaders = { 'content-type': 'application/json' };

describe('followableLocation', () => {
	it('follows an https address under /weatherapi/ on api.met.no', () => {
		expect(followableLocation('https://api.met.no/weatherapi/nowcast/2.0/complete?lat=1', first)).toBe(
			'https://api.met.no/weatherapi/nowcast/2.0/complete?lat=1',
		);
	});

	it('resolves a relative Location against the address requested', () => {
		expect(followableLocation('/weatherapi/locationforecast/2.0/compact?lat=60', first)).toBe(
			'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=60',
		);
	});

	it.each([
		['http://api.met.no/weatherapi/locationforecast/2.0/compact', 'plain http'],
		['https://docs.api.met.no/weatherapi/locationforecast/2.0/compact', 'another host'],
		['https://api.met.no:8443/weatherapi/locationforecast/2.0/compact', 'another port'],
		['https://user:pass@api.met.no/weatherapi/locationforecast/2.0/compact', 'credentials'],
		['https://api.met.no/doc/TermsOfService', 'outside /weatherapi/'],
		['https://api.met.no/weatherapi/locationforecast/2.0/documentation', 'documentation'],
		['https://api.met.no/weatherapi/locationforecast/2.0/documentation/', 'documentation with slash'],
		['https://example.org/weatherapi/locationforecast/2.0/compact', 'another site'],
	])('refuses %s (%s)', (location) => {
		expect(followableLocation(location, first)).toBeUndefined();
	});
});

describe('createSpacedRequest redirects', () => {
	it('follows a 301 and a 307 inside the weather API, always with GET', async () => {
		const target = 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=60.3913&lon=5.3221';
		const { send, calls } = fakeSend([
			{ statusCode: 301, headers: { location: target } },
			{ statusCode: 307, headers: { Location: target } },
			{ statusCode: 200, headers: jsonHeaders, body: '{"type":"Feature"}' },
		]);
		const response = await createSpacedRequest(send)(path, contact);
		expect(response.statusCode).toBe(200);
		expect(response.body).toStrictEqual({ type: 'Feature' });
		expect(calls.map((call) => call.method)).toStrictEqual(['GET', 'GET', 'GET']);
		expect(calls[2]?.url).toBe(target);
	});

	it('gives a redirect without a Location as it is, to the status mapping', async () => {
		const { send, calls } = fakeSend([{ statusCode: 302, headers: {} }]);
		const response = await createSpacedRequest(send)(path, contact);
		expect(response.statusCode).toBe(302);
		expect(response.redirectRefused).toBeUndefined();
		expect(calls).toHaveLength(1);
	});

	it('refuses a redirect to documentation and sends no second request', async () => {
		const { send, calls } = fakeSend([
			{ statusCode: 302, headers: { location: 'https://api.met.no/weatherapi/locationforecast/2.0/documentation' } },
		]);
		const response = await createSpacedRequest(send)(path, contact);
		expect(response.redirectRefused).toBe(true);
		expect(calls).toHaveLength(1);
	});

	it('refuses the fourth redirect whatever its target', async () => {
		const location = 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=60.3913&lon=5.3221&step=9';
		const { send, calls } = fakeSend([{ statusCode: 302, headers: { location } }]);
		const response = await createSpacedRequest(send)(path, contact);
		expect(response.redirectRefused).toBe(true);
		expect(calls).toHaveLength(4);
	});
});

describe('createSpacedRequest body flags', () => {
	it('flags a JSON body that does not parse as unreadable and keeps its text', async () => {
		const { send } = fakeSend([{ statusCode: 200, headers: jsonHeaders, body: '{"type":"Feat' }]);
		const response = await createSpacedRequest(send)(path, contact);
		expect(response.unreadable).toBe(true);
		expect(response.body).toBe('{"type":"Feat');
	});

	it('does not flag an empty JSON body', async () => {
		const { send } = fakeSend([{ statusCode: 200, headers: jsonHeaders, body: '' }]);
		const response = await createSpacedRequest(send)(path, contact);
		expect(response.unreadable).toBe(false);
	});

	it.each(['text/html; charset=utf-8', 'application/xhtml+xml'])('flags %s as HTML', async (contentType) => {
		const { send } = fakeSend([{ statusCode: 200, headers: { 'content-type': contentType }, body: '<html></html>' }]);
		const response = await createSpacedRequest(send)(path, contact);
		expect(response.html).toBe(true);
	});

	it('does not flag JSON as HTML', async () => {
		const { send } = fakeSend([{ statusCode: 200, headers: jsonHeaders, body: '{}' }]);
		const response = await createSpacedRequest(send)(path, contact);
		expect(response.html).toBe(false);
	});
});
