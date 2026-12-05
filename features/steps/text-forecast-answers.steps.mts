// Resolves a second clash between frozen step files. test/acceptance/ROA-18/sun-moon.steps.mts
// defines `MET answers with the recorded response <file> (status <n>)` for any file under
// test/fixtures/, and test/acceptance/ROA-20/text-forecast.steps.mts defines the same text for
// test/fixtures/textforecast/ with status 200. Both match, so the scenarios of ROA-20 that name a
// recorded text forecast could not run. The definition below has a higher priority, so it is the
// one used for those texts. It does what the ROA-20 step does: the recorded headers, the body
// gzip-compressed when the recording says so, and the parsed body for the scenario's checks.
// Texts of ROA-18 do not match it, so ROA-18 keeps its own step.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { Given } from 'quickpickle';
import { expect } from 'vitest';

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

interface State {
	roa11?: Record<string, unknown> & { defaultAnswer?: Answer };
	roa20?: Record<string, unknown>;
}

function repoFile(relative: string): string {
	return fileURLToPath(new URL(`../../${relative}`, import.meta.url));
}

Given(
	/^MET answers with the recorded response (test\/fixtures\/textforecast\/[a-z0-9-]+\.json) \(status 200\)$/,
	(state: State, file: string) => {
		const meta = JSON.parse(readFileSync(repoFile(file.replace(/\.json$/, '.meta.json')), 'utf8')) as {
			response: { status: number; headers: Record<string, string> };
		};
		const plain = readFileSync(repoFile(file));
		const headers = { ...meta.response.headers };
		const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
		headers['content-length'] = String(body.length);
		expect(meta.response.status, `recorded status of ${file}`).toBe(200);
		state.roa11 ??= { common: {}, items: [{}], answers: new Map(), sent: [], ran: false };
		state.roa11.defaultAnswer = { statusCode: 200, headers, body };
		state.roa20 ??= {};
		state.roa20.body = JSON.parse(plain.toString('utf8')) as Record<string, unknown>;
	},
	1,
);
