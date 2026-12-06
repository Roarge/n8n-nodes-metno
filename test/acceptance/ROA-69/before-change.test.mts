// Criterion 9 of ROA-69: each scenario of criteria 1 to 8 runs through the node, with MET's
// answers served by the test, and gives the source the issue asks for, which Weather Alert and
// Nowcast items before the change do not give. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import {
	attribution,
	clockTime,
	expectInstant,
	headerlessAnswer,
	licenceUrl,
	outputItems,
	recordedAnswer,
	resources,
	runNode,
	sourceKeys,
	sourceOf,
	type Output,
	type Resource,
} from './harness.mts';

const both: Resource[] = ['Weather Alert', 'Nowcast'];
const outputs: Output[] = ['Simplified', 'Raw'];

describe('ROA-69 criterion 9', () => {
	it('each scenario of criteria 1 to 8 runs through the node with MET answers served by the test', async () => {
		for (const resource of both) {
			const expected = resources[resource];
			for (const output of outputs) {
				const label = `${resource} with Output ${output}`;

				// Criterion 1: fetchedAt is the time the answer was received.
				const timed = await runNode({ resource, output, answer: recordedAnswer(resource), clock: true });
				outputItems(timed, resource, output).forEach((item, index) => {
					expectInstant(sourceOf(item, index).fetchedAt, clockTime, `${label}: source.fetchedAt of item ${index + 1}`);
				});

				// Criteria 2, 3, 5, 6 and 7: the recording without a set clock.
				const fresh = await runNode({ resource, output, answer: recordedAnswer(resource), clock: false });
				outputItems(fresh, resource, output).forEach((item, index) => {
					const source = sourceOf(item, index);
					const at = `${label}: source of item ${index + 1}`;
					expect(source.expires, `${at}, expires`).toBe(expected.expires);
					expect(source.lastModified, `${at}, lastModified`).toBe(expected.lastModified);
					expect(Object.prototype.hasOwnProperty.call(source, 'revalidatedAt'), `${at}, has revalidatedAt`).toBe(true);
					expect(source.revalidatedAt, `${at}, revalidatedAt`).toBeNull();
					expect(source.fromStore, `${at}, fromStore`).toBe(false);
					expect(source.product, `${at}, product`).toBe(expected.product);
				});
			}

			// Criterion 4: no Expires and no Last-Modified.
			const headerless = await runNode({
				resource,
				output: 'Simplified',
				answer: headerlessAnswer(resource),
				clock: false,
			});
			outputItems(headerless, resource, 'Simplified').forEach((item, index) => {
				const source = sourceOf(item, index);
				const at = `${resource} without the headers: source of item ${index + 1}`;
				expect(Object.prototype.hasOwnProperty.call(source, 'expires'), `${at}, has expires`).toBe(true);
				expect(source.expires, `${at}, expires`).toBeNull();
				expect(Object.prototype.hasOwnProperty.call(source, 'lastModified'), `${at}, has lastModified`).toBe(true);
				expect(source.lastModified, `${at}, lastModified`).toBeNull();
			});

			// Criterion 8: the whole source.
			const whole = await runNode({ resource, output: 'Simplified', answer: recordedAnswer(resource), clock: true });
			outputItems(whole, resource, 'Simplified').forEach((item, index) => {
				const source = sourceOf(item, index);
				const at = `${resource}: source of item ${index + 1}`;
				expect(Object.keys(source).sort(), `${at}, keys`).toStrictEqual([...sourceKeys].sort());
				expect(source.attribution, `${at}, attribution`).toBe(attribution);
				expect(source.licenceUrl, `${at}, licenceUrl`).toBe(licenceUrl);
			});
		}
	}, 60_000);
});
