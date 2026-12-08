// Criterion 3 of ROA-76: every row of the scenarios of criteria 1 and 2 runs through the node, with
// MET's answers served by the test, and gives the outcome the issue asks for. The rows of scenario 1
// fail on the node before the change. The rows of scenario 2 pass before and after it. See
// README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	derivedSourceKeys,
	expectDerived,
	expectItems,
	expectSourceKeys,
	keepsDerivedField,
	keepsNoDerivedField,
	plainSourceKeys,
	runSelected,
} from './harness.mts';

describe('ROA-76 criterion 3', () => {
	it('every row of the scenario of Fields that leave out the derived field gives items without derived or derivedNote', async () => {
		expect(keepsNoDerivedField.length).toBe(3);
		for (const row of keepsNoDerivedField) {
			const label = `${row.operation} with Fields ${row.fields.join(', ')}`;
			const items = await runSelected(row.operation, row.fields);
			expectItems(items, row, label);
			expectSourceKeys(items, plainSourceKeys, label);
		}
	});

	it('every row of the scenario of Fields that keep the derived field gives items naming it in derived with the note', async () => {
		expect(keepsDerivedField.length).toBe(3);
		for (const row of keepsDerivedField) {
			const label = `${row.operation} with Fields ${row.fields.join(', ')}`;
			const items = await runSelected(row.operation, row.fields);
			expectItems(items, row, label);
			expectSourceKeys(items, derivedSourceKeys, label);
			expectDerived(items, row.derived as string[], label);
		}
	});
});
