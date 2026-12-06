// Criterion 7 of ROA-68: each scenario of criteria 1 to 6 runs through the node, with MET's
// answers served by the test, and gives the outcome the issue asks for, which the handling of
// Weather Alert before the change does not give. See README.md in this directory.

import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	alertsUrl,
	cutOffAnswer,
	deprecatedWarning,
	emptyAnswer,
	failingAnswer,
	htmlAnswer,
	marineFixture,
	outputItems,
	recordedAnswer,
	runAlerts,
	type RunResult,
} from './harness.mts';

// Every request is the Weather Alert Get Many request of the scenarios, answered by the test.
function expectAlertRequests(result: RunResult, count: number, counties: Array<string | undefined>): void {
	expect(result.sent.length, 'requests sent').toBe(count);
	result.sent.forEach((url, index) => {
		const [path, query = ''] = url.split('?');
		expect(path, `URL of request ${index + 1}`).toBe(alertsUrl);
		const county = counties[index];
		const expected = ['lang=en', 'geographicDomain=marine', ...(county === undefined ? [] : [`county=${county}`])];
		expect(query.split('&').sort(), `query of request ${index + 1}`).toStrictEqual(expected.sort());
	});
}

function failureOf(result: RunResult): Error & { failure?: { cause?: unknown } } {
	expect(result.failure, 'execute threw').toBeInstanceOf(Error);
	return result.failure as Error & { failure?: { cause?: unknown } };
}

describe('ROA-68 criterion 7', () => {
	it('each scenario of criteria 1 to 6 runs through the node with MET answers served by the test', async () => {
		// Criterion 1: a failing status, Continue On Fail off.
		const statuses: Array<[number, string | undefined, string]> = [
			[400, 'configuration-invalid', 'MET Norway did not accept the request parameters'],
			[403, 'credential-invalid', 'MET Norway refused the request'],
			[404, undefined, 'MET Norway has no data for this request'],
			[422, 'configuration-invalid', 'The location is outside the area covered by Weather Alert'],
			[429, 'rate-limited', 'MET Norway is limiting requests from this n8n instance'],
			[503, 'temporarily-unavailable', 'MET Norway is temporarily unavailable'],
			[500, undefined, 'MET Norway answered with status 500'],
		];
		for (const [status, cause, message] of statuses) {
			const result = await runAlerts({ items: [{}], answers: [failingAnswer(status)], continueOnFail: false });
			expectAlertRequests(result, 1, [undefined]);
			const error = failureOf(result);
			expect(error, `status ${status} gives an API error`).toBeInstanceOf(NodeApiError);
			expect(error.failure?.cause, `failure cause for status ${status}`).toBe(cause);
			expect(error.message, `message for status ${status}`).toBe(message);
		}

		// Criterion 2: Continue On Fail, a 503 and then the recording.
		const mixed = await runAlerts({
			items: [{ County: '46' }, {}],
			answers: [failingAnswer(503), recordedAnswer(marineFixture)],
			continueOnFail: true,
		});
		expectAlertRequests(mixed, 2, ['46', undefined]);
		const mixedItems = outputItems(mixed);
		expect(mixedItems.length, 'output items after a 503 and the recording').toBe(30);
		expect(mixedItems[0]?.json).toStrictEqual({ error: 'MET Norway is temporarily unavailable' });

		// Criterion 2: Continue On Fail, a 429 stops the rest.
		const limited = await runAlerts({
			items: [{ County: '46' }, { County: '50' }, { County: '18' }],
			answers: [failingAnswer(429)],
			continueOnFail: true,
		});
		expectAlertRequests(limited, 1, ['46']);
		expect(outputItems(limited).map((item) => item.json)).toStrictEqual([
			{ error: 'MET Norway is limiting requests from this n8n instance' },
			{ error: 'MET Norway is limiting requests from this n8n instance' },
			{ error: 'MET Norway is limiting requests from this n8n instance' },
		]);

		// Criterion 3: an HTML page.
		const html = await runAlerts({ items: [{}], answers: [htmlAnswer()], continueOnFail: false });
		expectAlertRequests(html, 1, [undefined]);
		const htmlError = failureOf(html);
		expect(htmlError, 'the HTML page gives an input error').toBeInstanceOf(NodeOperationError);
		expect(htmlError instanceof NodeApiError, 'the HTML page gives no API error').toBe(false);
		expect(htmlError.failure?.cause).toBe('configuration-invalid');
		expect(htmlError.message).toBe('MET Norway does not recognise the request path');

		// Criterion 4: a cut-off body.
		const cutOff = await runAlerts({ items: [{}], answers: [cutOffAnswer()], continueOnFail: false });
		expectAlertRequests(cutOff, 1, [undefined]);
		const cutOffError = failureOf(cutOff);
		expect(cutOffError, 'the cut-off body gives an API error').toBeInstanceOf(NodeApiError);
		expect(cutOffError.failure?.cause).toBe('temporarily-unavailable');
		expect(cutOffError.message).toBe('MET Norway sent a response that could not be read');

		// Criterion 5: a 203.
		const deprecated = await runAlerts({
			items: [{}],
			answers: [recordedAnswer(marineFixture, 203)],
			continueOnFail: false,
		});
		expectAlertRequests(deprecated, 1, [undefined]);
		const deprecatedItems = outputItems(deprecated);
		expect(deprecatedItems.length, 'items of the 203 answer').toBe(29);
		for (const item of deprecatedItems) {
			expect((item.json.source as Record<string, unknown> | undefined)?.warning).toBe(deprecatedWarning);
		}

		// Criterion 6: an empty body.
		const empty = await runAlerts({ items: [{}], answers: [emptyAnswer()], continueOnFail: false });
		expectAlertRequests(empty, 1, [undefined]);
		expect(outputItems(empty).length, 'items of the empty answer').toBe(0);
	}, 30_000);
});
