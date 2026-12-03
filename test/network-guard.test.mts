// Self-test of the network guard in test/support/network-guard.mts.
import https from 'node:https';
import { describe, expect, it } from 'vitest';

import { takeBlockedAttempts } from './support/network-guard.mts';

describe('network guard', () => {
	it('rejects a fetch to a real server with a clear message', async () => {
		await expect(fetch('https://example.org/')).rejects.toThrow(
			/Network access is blocked in tests: fetch to https:\/\/example\.org\//,
		);

		// The guard also records the attempt so that a test which swallows the error still
		// fails. Taking the record here keeps this self-test green.
		expect(takeBlockedAttempts()).toHaveLength(1);
	});

	it('blocks a request through node:https', () => {
		expect(() => https.get('https://example.org/')).toThrow(/node:https request/);
		expect(takeBlockedAttempts()).toHaveLength(1);
	});
});
