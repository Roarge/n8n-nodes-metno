// Unit tests for the limits of the store (R-CA-12, R-CA-13) and the times of its messages
// (R-ER-13, R-ER-14). The acceptance tests of ROA-28 cover the node end to end.

import { describe, expect, it } from 'vitest';
import * as store from '../../nodes/MetNorwayWeather/store.ts';

const url = (lat: string) => `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}`;

function entryAt(lat: string, usedAt: number, bytes: number): store.StoredResponse {
	return store.entryFor({
		url: url(lat),
		body: 'x'.repeat(bytes),
		status: 200,
		headers: {},
		receivedAt: usedAt,
		minimumMs: 0,
	});
}

describe('allowedAtText', () => {
	it('rounds a time with milliseconds up to the next whole second', () => {
		const base = Date.parse('2026-12-03T12:30:00Z');
		expect(store.allowedAtText(base)).toBe('2026-12-03T12:30:00Z');
		expect(store.allowedAtText(base + 1)).toBe('2026-12-03T12:30:01Z');
		expect(store.allowedAtText(base + 999)).toBe('2026-12-03T12:30:01Z');
	});
});

describe('store limits', () => {
	it('drops a body over 512 kB and keeps its timing', () => {
		const staticData: Record<string, unknown> = {};
		store.storeResponse(staticData, entryAt('60.01', 0, 600_001));
		const [kept] = store.storedEntries(staticData);
		expect(kept?.body).toBeNull();
		expect(kept?.nextAllowedAt).toBeGreaterThan(0);
	});

	it('removes the least recently used body once there are more than 20', () => {
		const staticData: Record<string, unknown> = {};
		for (let index = 0; index < 21; index++) {
			store.storeResponse(staticData, entryAt(`60.${index}`, index * 1000, 10));
		}
		const bodies = store.storedEntries(staticData).filter((entry) => entry.body !== null);
		expect(bodies).toHaveLength(20);
		expect(store.storedEntries(staticData).find((entry) => entry.url === url('60.0'))?.body).toBeNull();
	});

	it('keeps timing for at most 200 URLs and removes the one received longest ago', () => {
		const staticData: Record<string, unknown> = {};
		for (let index = 0; index < 201; index++) {
			store.storeResponse(staticData, entryAt(`60.${index}`, index, 1));
		}
		const all = store.storedEntries(staticData);
		expect(all).toHaveLength(200);
		expect(all.find((entry) => entry.url === url('60.0'))).toBeUndefined();
	});

	it('pauses and holds back URLs with the times the messages give', () => {
		const staticData: Record<string, unknown> = {};
		store.pauseRequests(staticData, 1000);
		expect(store.pausedUntil(staticData)).toBe(1000);
		store.holdUrl(staticData, url('60.5'), { until: 5000, now: 4000, status: 503 });
		expect(store.storedEntry(staticData, url('60.5'))?.nextAllowedAt).toBe(5000);
		expect(store.storedEntry(staticData, url('60.5'))?.body).toBeNull();
	});
});
