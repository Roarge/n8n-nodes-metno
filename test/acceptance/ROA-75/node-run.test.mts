// Criterion 4 of ROA-75: the scenarios of operations.feature run through the node, with MET's
// answers served by the test. The tests of scenario 1 fail before the change and pass after it.
// Those of scenarios 2 and 3 pass before and after. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	defaultRows,
	expectOption,
	expectRecordedRequest,
	expectSameNames,
	operationParameter,
	optionRows,
	outputItems,
	parameterRows,
	parseSettings,
	recordedAnswer,
	requestRows,
	runNode,
	shownParameters,
} from './harness.mts';

describe('ROA-75 criterion 4', () => {
	it('every row of the Operation option scenario gives the value and action of section 2', async () => {
		for (const row of optionRows) {
			const operation = await operationParameter(row.resource);
			expectOption(operation, row.operation, row.value, row.action, `Resource ${row.resource}`);
		}
	});

	it('every row of the default operation scenario gives the new default value', async () => {
		for (const row of defaultRows) {
			const operation = await operationParameter(row.resource);
			expect(operation.default, `the default Operation of ${row.resource}`).toBe(row.value);
		}
	});

	it('every row of the shown parameters scenario shows the same parameters as before', async () => {
		for (const row of parameterRows) {
			const shown = await shownParameters(row.resource, row.operation);
			expectSameNames(shown, row.parameters, `${row.resource} ${row.operation}`);
		}
	});

	it('every row of the new value scenario sends its recorded request and outputs its items', async () => {
		for (const row of requestRows) {
			const label = `${row.resource} ${row.operation}`;
			const result = await runNode(row.resource, row.operation, parseSettings(row.settings), recordedAnswer(row.answer));
			expectRecordedRequest(result.sent, row.answer, label);
			expect(outputItems(result, label).length, `${label}: items`).toBe(row.count);
		}
	});
});
