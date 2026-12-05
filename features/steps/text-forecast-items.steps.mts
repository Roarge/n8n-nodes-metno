// Resolves a third clash between frozen step files. test/acceptance/ROA-18/sun-moon.steps.mts
// defines `every item holds (.+)` for any text, and test/acceptance/ROA-20/text-forecast.steps.mts
// defines `every item holds <name "value" pairs>` and `every item holds synoptic equal to ...`.
// Both match the Text Forecast texts, so those scenarios could not run. The two definitions below
// have a higher priority, so they are used for these texts, and they do the checks of the ROA-20
// step: each item holds the field with the value given, compared with toStrictEqual.

import { Then } from 'quickpickle';
import { expect } from 'vitest';

type Item = { json: Record<string, unknown> };

interface State {
	roa11?: { ran?: boolean; failure?: unknown; output?: unknown };
	roa20?: { body?: Record<string, unknown> };
}

const pair = '[A-Za-z_][A-Za-z0-9_]* "[^"]*"';
const pairs = `${pair}(?:(?:, | and )${pair})*`;

function pairList(text: string): Array<[string, string]> {
	return [...text.matchAll(/([A-Za-z_][A-Za-z0-9_]*) "([^"]*)"/g)].map((match) => [
		match[1] as string,
		match[2] as string,
	]);
}

function outputItems(state: State): Item[] {
	const run = state.roa11 ?? {};
	expect(run.ran, 'the node has not run').toBe(true);
	expect(run.failure, 'the node stopped with an error').toBeUndefined();
	expect(Array.isArray(run.output), 'the node returned no list of outputs').toBe(true);
	const items: Item[] = [];
	for (const output of run.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the node is not a list of items').toBe(true);
		items.push(...(output as Item[]));
	}
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	return items;
}

function jsonOf(item: Item, n: number): Record<string, unknown> {
	const json = item.json;
	expect(json !== null && typeof json === 'object' && !Array.isArray(json), `the json of output item ${n} is an object`).toBe(
		true,
	);
	return json;
}

Then(new RegExp(`^every item holds (${pairs})$`), (state: State, list: string) => {
	const expected = pairList(list);
	outputItems(state).forEach((item, index) => {
		const json = jsonOf(item, index + 1);
		for (const [name, value] of expected) {
			expect(Object.prototype.hasOwnProperty.call(json, name), `output item ${index + 1} holds a field named ${name}`).toBe(
				true,
			);
			expect(json[name], `${name} of output item ${index + 1}`).toStrictEqual(value);
		}
	});
}, 1);

Then(
	/^every item holds synoptic equal to the top-level "synoptic" of the response, (\d+) characters starting "([^"]*)"$/,
	(state: State, length: string, start: string) => {
		const body = state.roa20?.body;
		expect(body, 'MET has been given no recorded answer').toBeDefined();
		const synoptic = (body as Record<string, unknown>).synoptic;
		expect(typeof synoptic, 'top-level synoptic of the answer').toBe('string');
		expect((synoptic as string).length, 'length of the synoptic text').toBe(Number(length));
		expect((synoptic as string).startsWith(start), 'start of the synoptic text').toBe(true);
		outputItems(state).forEach((item, index) => {
			expect(jsonOf(item, index + 1).synoptic, `synoptic of output item ${index + 1}`).toStrictEqual(synoptic);
		});
	},
	1,
);
