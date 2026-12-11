import { describe, expect, it } from 'vitest';
import { NodeApiError, type INode } from 'n8n-workflow';
import { statusError, stopsLaterItems } from '../../../nodes/MetNorwayWeather/errors.ts';

const node: INode = {
	id: 'roa-21-unit-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function response(statusCode: number, body: string, headers: Record<string, string> = {}) {
	return { statusCode, headers, body };
}

describe('stopsLaterItems', () => {
	it('gives the later items the error only after 403, not after 429 (R-ER-12, R-ER-13)', () => {
		expect([403, 429].map(stopsLaterItems)).toStrictEqual([true, false]);
		expect([200, 400, 404, 422, 429, 500, 502, 503].map(stopsLaterItems)).toStrictEqual([
			false, false, false, false, false, false, false, false,
		]);
	});
});

describe('statusError', () => {
	it('gives an API error whose cause and message follow section 9', () => {
		const error = statusError(node, response(503, '503 Service Unavailable\n'), { resource: 'Forecast' });
		expect(error).toBeInstanceOf(NodeApiError);
		expect(error.message).toBe('MET Norway is temporarily unavailable');
		expect(error.failure).toStrictEqual({ cause: 'temporarily-unavailable' });
		expect(error.httpCode).toBe('503');
	});

	it('gives the 400 description from the second line of MET\'s body, trimmed', () => {
		const body = "400 Bad Request\nInvalid parameter 'lat': Illegal latitude value \n";
		const error = statusError(node, response(400, body), { resource: 'Forecast' });
		expect(error.description).toBe("Invalid parameter 'lat': Illegal latitude value");
	});

	it('names the resource and the coverage in a 422 only when a coverage is given', () => {
		const line = 'The location is outside the geographic area supported by the product.';
		const body = `422 Unprocessable Entity\n${line}\n`;
		const forecast = statusError(node, response(422, body), { resource: 'Forecast' });
		expect(forecast.message).toBe('The location is outside the area covered by Forecast');
		expect(forecast.description).toBe(line);
		const nowcast = statusError(node, response(422, body), {
			resource: 'Nowcast',
			coverage: 'Norway, Sweden, Finland and Denmark',
		});
		expect(nowcast.message).toBe('The location is outside the area covered by Nowcast');
		expect(nowcast.description).toBe(`${line} Nowcast covers Norway, Sweden, Finland and Denmark.`);
	});

	it('gives no failure cause for an unlisted status and keeps its X-ErrorClass', () => {
		const error = statusError(
			node,
			response(405, '405 Method Not Allowed\nRequest could not be served\n', {
				'X-ErrorClass': 'Validation',
			}),
			{ resource: 'Forecast' },
		);
		expect(error.message).toBe('MET Norway answered with status 405');
		expect(error.failure).toBeUndefined();
		expect(error.description).toBe('Request could not be served. X-ErrorClass: Validation');
	});

	it('gives a 429 the rate-limited cause and no retry time', () => {
		const error = statusError(node, response(429, '429 Too Many Requests\n'), { resource: 'Forecast' });
		expect(error.failure).toStrictEqual({ cause: 'rate-limited' });
		expect(error.description).toContain('slow down');
	});
});
