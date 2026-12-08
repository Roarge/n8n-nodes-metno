// Unit tests of the limits of the store (ROA-28): the size and count of bodies, the timing kept
// without a body, the hold after a server fault and the pause after a 429.

import { describe, expect, it } from 'vitest';
import {
	entryFor,
	holdUrl,
	maxStoredBodies,
	maxStoredBytes,
	maxTimedUrls,
	maxBodyBytes,
	nextAllowedFor,
	pauseNode,
	pausedUntil,
	storedEntries,
	storedEntry,
	storeResponse,
	touchStored,
} from '../nodes/MetNorwayWeather/store.ts';

const minute = 60 * 1000;
const t0 = Date.parse('2026-12-03T12:00:00Z');

// A JSON body of about `size` bytes, with no whitespace outside strings.
function bodyOf(size: number): { text: string } {
	return { text: 'x'.repeat(size - 10) };
}

function store(staticData: Record<string, unknown>, url: string, size: number, at: number, lastToEvict = false) {
	storeResponse(
		staticData,
		entryFor({
			url,
			body: bodyOf(size),
			status: 200,
			headers: {
				date: new Date(at).toUTCString(),
				expires: new Date(at + minute).toUTCString(),
			},
			receivedAt: at,
			minimumMs: 0,
			lastToEvict,
		}),
	);
}

describe('ROA-28 store limits', () => {
	it('does not keep a body over 512 kB but keeps its timing', () => {
		const data: Record<string, unknown> = {};
		store(data, 'u1', maxBodyBytes + 1000, t0);
		expect(storedEntry(data, 'u1')).toBeUndefined();
		expect(nextAllowedFor(data, 'u1')).toBe(t0 + 5 * minute);
	});

	it('removes the least recently used body first, and a touch protects it', () => {
		const data: Record<string, unknown> = {};
		for (let i = 0; i < maxStoredBodies; i++) {
			store(data, `u${i}`, 1000, t0 + i);
		}
		touchStored(data, 'u0');
		store(data, 'new', 1000, t0 + 100);
		expect(storedEntry(data, 'u0')).toBeDefined();
		expect(storedEntry(data, 'u1')).toBeUndefined();
		expect(storedEntries(data)).toHaveLength(maxStoredBodies);
	});

	it('keeps the total size of bodies within 1 MB', () => {
		const data: Record<string, unknown> = {};
		for (let i = 0; i < 4; i++) {
			store(data, `u${i}`, 300000, t0 + i);
		}
		const total = storedEntries(data).reduce((sum, entry) => sum + JSON.stringify(entry.body).length, 0);
		expect(total).toBeLessThanOrEqual(maxStoredBytes);
		expect(storedEntry(data, 'u0')).toBeUndefined();
		expect(storedEntry(data, 'u3')).toBeDefined();
	});

	it('removes CAP files after the other bodies', () => {
		const data: Record<string, unknown> = {};
		store(data, 'cap', 1000, t0, true);
		for (let i = 0; i < maxStoredBodies; i++) {
			store(data, `u${i}`, 1000, t0 + 1 + i);
		}
		expect(storedEntry(data, 'cap')).toBeDefined();
		expect(storedEntry(data, 'u0')).toBeUndefined();
	});

	it('keeps timing for at most 200 URLs, oldest first', () => {
		const data: Record<string, unknown> = {};
		for (let i = 0; i < maxTimedUrls + 1; i++) {
			holdUrl(data, `t${i}`, t0 + minute + i);
		}
		expect(nextAllowedFor(data, 't0')).toBeUndefined();
		expect(nextAllowedFor(data, `t${maxTimedUrls}`)).toBe(t0 + minute + maxTimedUrls);
	});

	it('holds a URL and a pause as instants', () => {
		const data: Record<string, unknown> = {};
		holdUrl(data, 'u', t0 + minute);
		expect(nextAllowedFor(data, 'u')).toBe(t0 + minute);
		expect(pausedUntil(data)).toBeUndefined();
		pauseNode(data, t0 + 10 * minute);
		expect(pausedUntil(data)).toBe(t0 + 10 * minute);
	});
});
