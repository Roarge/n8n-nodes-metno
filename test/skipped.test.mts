import { describe, it, expect } from 'vitest';

describe('a skipped test', () => {
	it.skip('is never run', () => {
		expect(true).toBe(false);
	});
});
