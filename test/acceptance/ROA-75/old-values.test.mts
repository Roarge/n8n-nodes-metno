// Criterion 1 of ROA-75 (R-UI-01): no Operation parameter of the node offers an old value. See
// README.md in this directory.

import { describe, expect, it } from 'vitest';
import { nodeProperties } from './harness.mts';

describe('ROA-75 criterion 1', () => {
	it('no Operation parameter of the node offers the value getMany, sun or moon', async () => {
		const operations = (await nodeProperties()).filter(
			(property) => property.displayName === 'Operation' || property.name === 'operation',
		);
		expect(operations.length, 'Operation parameters of the node').toBeGreaterThan(0);
		for (const operation of operations) {
			expect(Array.isArray(operation.options), 'an Operation parameter has options').toBe(true);
			const values = (operation.options as Array<Record<string, unknown>>).map((option) => option.value);
			for (const old of ['getMany', 'sun', 'moon']) {
				expect(values, `the values of the Operation parameter for ${JSON.stringify(operation.displayOptions)}`).not.toContain(old);
			}
		}
	});
});
