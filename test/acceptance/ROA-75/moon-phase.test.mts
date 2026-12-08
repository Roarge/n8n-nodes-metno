// Criterion 3 of ROA-75 (R-SM-01): Get Moon Events under its new value still gives each moon item
// the moon phase of the answer. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import { outputItems, parseSettings, recordedAnswer, runNode } from './harness.mts';

describe('ROA-75 criterion 3', () => {
	it('the four moon items of Get Moon Events each carry moonphase 302.98', async () => {
		const result = await runNode(
			'Sun and Moon',
			'Get Moon Events',
			parseSettings('Latitude 60.3913, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00"'),
			recordedAnswer('test/fixtures/sunrise/sr-moon-bergen-winter.json'),
		);
		const items = outputItems(result, 'Get Moon Events');
		expect(items.length, 'moon items').toBe(4);
		items.forEach((item, index) => {
			expect(item.json.moonphase, `moonphase of moon item ${index + 1}`).toBe(302.98);
		});
	});
});
