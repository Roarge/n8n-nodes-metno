// Criterion 4 of ROA-94: each scenario of examples.feature run through the node, with MET's answer
// served by the test. Each test fails before the change and passes after it. See README.md in this
// directory.

import { afterEach, describe, it } from 'vitest';
import {
	ExamplesNode,
	exampleAddress,
	exampleFile,
	expectFirstGeometry,
	expectFromStore,
	expectGeometries,
	expectIncludeGeometry,
	expectNoField,
	expectOneGet,
	expectOnePerFeature,
	expectQuery,
	expectRequestCount,
	expectSameNames,
	parameterRows,
	restoreClock,
	setClock,
	shownParameter,
	shownParameters,
} from './harness.mts';

afterEach(() => {
	restoreClock();
});

describe('ROA-94 criterion 4', () => {
	it('every row of the parameters scenario shows Include Geometry for Get Examples', async () => {
		for (const row of parameterRows) {
			const label = `Output ${row.output}`;
			const shown = await shownParameters('Weather Alert', 'Get Examples', row.output);
			expectSameNames(shown, row.parameters, label);
			const property = await shownParameter('Weather Alert', 'Get Examples', row.output, 'Include Geometry');
			expectIncludeGeometry(property, label);
		}
	});

	it('the English examples scenario with Include Geometry on gives each item its geometry', async () => {
		const node = new ExamplesNode();
		node.output = 'Simplified';
		node.includeGeometry = true;
		node.language = 'en';
		node.answerWith(exampleFile);
		const run = await node.run();
		expectOneGet(run, exampleAddress);
		expectQuery(run, 'lang=en');
		expectOnePerFeature(run, 5, exampleFile);
		expectGeometries(run, 5, exampleFile);
		expectFirstGeometry(run, 'Polygon', [10.579112, 65.471135]);
		expectNoField(run, 'resources, altitude_above_sea_level or ceiling_above_sea_level');
	});

	it('the scenario switching Include Geometry on between two runs adds geometry without a request', async () => {
		const node = new ExamplesNode();
		node.output = 'Simplified';
		node.language = 'en';
		setClock('2026-12-03T21:50:53Z');
		node.answerWith(exampleFile);
		const first = await node.run();
		expectRequestCount(first, 1);
		expectOnePerFeature(first, 5, exampleFile);
		expectNoField(first, 'geometry');

		setClock('2026-12-03T21:55:00Z');
		node.includeGeometry = true;
		const second = await node.run();
		expectRequestCount(second, 0);
		expectOnePerFeature(second, 5, exampleFile);
		expectGeometries(second, 5, exampleFile);
		expectFromStore(second);
	});
});
