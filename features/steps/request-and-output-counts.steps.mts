// Resolves a clash between two frozen step files. test/acceptance/ROA-18/sun-moon.steps.mts and
// test/acceptance/ROA-20/text-forecast.steps.mts both define the step texts
// `it sends one GET request to "<address>"` and `it outputs <n> items` with the same patterns.
// QuickPickle refuses to run a step that matches two definitions of equal priority, so every
// scenario using these two texts failed. A definition with a higher priority wins, and the two
// frozen files are left as they are. The checks below are the ones both files make.

import { Then } from 'quickpickle';
import { expect } from 'vitest';

interface SentRequest {
	helper?: string;
	options: Record<string, unknown>;
}

interface RecordedRun {
	ran?: boolean;
	sent?: SentRequest[];
	output?: unknown;
	failure?: unknown;
}

interface State {
	roa11?: RecordedRun;
}

function requestUrl(options: Record<string, unknown>): string {
	let url = typeof options.url === 'string' ? options.url : '';
	const base = options.baseURL;
	if (typeof base === 'string' && base !== '' && !/^[a-z]+:\/\//i.test(url)) {
		url = `${base.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
	}
	const qs = options.qs;
	if (qs !== null && typeof qs === 'object') {
		const extra = Object.entries(qs as Record<string, unknown>)
			.filter(([, value]) => value !== undefined)
			.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
		if (extra.length > 0) {
			url += (url.includes('?') ? '&' : '?') + extra.join('&');
		}
	}
	return url;
}

Then(
	/^it sends one GET request to "(https:\/\/[^"]+)"$/,
	(state: State, address: string) => {
		const run = state.roa11 ?? {};
		expect(run.ran, 'the node has not run').toBe(true);
		expect((run.sent ?? []).length, 'number of requests sent').toBe(1);
		const options = (run.sent as SentRequest[])[0]?.options ?? {};
		expect(options.method === undefined ? 'GET' : options.method, 'method').toBe('GET');
		expect(requestUrl(options).split('?')[0], 'address without the query').toBe(address);
	},
	1,
);

Then(
	/^it outputs (\d+) items$/,
	(state: State, count: string) => {
		const run = state.roa11 ?? {};
		expect(run.ran, 'the node has not run').toBe(true);
		expect(run.failure, 'the node stopped with an error').toBeUndefined();
		expect(Array.isArray(run.output), 'the node returned no list of outputs').toBe(true);
		let total = 0;
		for (const output of run.output as unknown[]) {
			expect(Array.isArray(output), 'an output of the node is not a list of items').toBe(true);
			total += (output as unknown[]).length;
		}
		expect(total, 'number of output items').toBe(Number(count));
	},
	1,
);
