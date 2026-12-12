// Node-level tests for an answer whose body has an unsupported Content-Encoding and a status that
// stops the requests (R-ER-12, R-ER-11, ROA-97). The frozen harness of ROA-97 runs the node with
// MET's answers served by the test; nothing reaches the network.
import { describe, expect, it, vi } from 'vitest';
import {
	recordedAnswer,
	runNode,
	type Answer,
	type RunResult,
} from './acceptance/ROA-97/harness.mts';

const first = [
	['Latitude', '59.9139'],
	['Longitude', '10.7522'],
] as Array<[string, string]>;
const second = [
	['Latitude', '60.3913'],
	['Longitude', '5.3221'],
	['Altitude', '12'],
] as Array<[string, string]>;
const brMessage = 'The answer from MET Norway uses an unsupported Content-Encoding: br';

function brAnswer(statusCode: number): Answer {
	const plain = recordedAnswer('lf-compact-bergen').body;
	return {
		statusCode,
		headers: { 'content-type': 'application/json', 'content-encoding': 'br', 'content-length': String(plain.length) },
		body: plain,
	};
}

function errorsOf(result: RunResult): unknown[] {
	return (result.items ?? []).map((item) => item.json.error);
}

describe('an unsupported Content-Encoding with a status that stops the requests (ROA-97)', () => {
	it('sends no request after a 403 in br, and gives each later item its error (R-ER-12)', async () => {
		const result = await runNode({
			resource: 'Forecast',
			operation: 'Get',
			output: 'Raw',
			items: [first, second],
			answers: [brAnswer(403), recordedAnswer('lf-compact-bergen')],
			continueOnFail: true,
		});
		expect(result.failure).toBeUndefined();
		expect(result.sent.length).toBe(1);
		expect(errorsOf(result)).toStrictEqual([brMessage, brMessage]);
	});

	it('sends no request after a 429 in br, and pauses the later item (R-ER-13)', async () => {
		// The harness resets the fake timers, so the clock is fixed by a spy on Date.now, which it leaves alone.
		const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-03T12:00:00Z'));
		try {
			const result = await runNode({
				resource: 'Forecast',
				operation: 'Get',
				output: 'Raw',
				items: [first, second],
				answers: [brAnswer(429), recordedAnswer('lf-compact-bergen')],
				continueOnFail: true,
			});
			expect(result.failure).toBeUndefined();
			expect(result.sent.length).toBe(1);
			expect(errorsOf(result)).toStrictEqual([
				brMessage,
				'Requests to MET Norway are paused until 2026-12-03T12:10:00Z',
			]);
		} finally {
			clock.mockRestore();
		}
	});

	it('fails the run at the first item, with no further request, when Continue On Fail is off', async () => {
		const result = await runNode({
			resource: 'Forecast',
			operation: 'Get',
			output: 'Raw',
			items: [first, second],
			answers: [brAnswer(429), recordedAnswer('lf-compact-bergen')],
			continueOnFail: false,
		});
		expect(result.sent.length).toBe(1);
		expect((result.failure as Error).message).toBe(brMessage);
	});

	it('gives one error item for a 200 in br and sends the next item its request', async () => {
		const result = await runNode({
			resource: 'Forecast',
			operation: 'Get',
			output: 'Raw',
			items: [first, second],
			answers: [brAnswer(200), recordedAnswer('lf-compact-bergen')],
			continueOnFail: true,
		});
		expect(result.sent.length).toBe(2);
		expect(errorsOf(result)).toStrictEqual([brMessage, undefined]);
	});
});
