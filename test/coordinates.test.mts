import { NodeApiError, NodeError } from 'n8n-workflow';
import type { INode } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { prepareCoordinates } from '../nodes/MetNorwayWeather/coordinates.ts';

const node: INode = {
	id: 'unit-test-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function refusedMessage(latitude: number | string, longitude: number | string): string {
	try {
		prepareCoordinates(node, latitude, longitude);
	} catch (error) {
		expect(error).toBeInstanceOf(NodeError);
		expect(error).not.toBeInstanceOf(NodeApiError);
		return (error as Error).message;
	}
	throw new Error('expected the coordinates to be refused');
}

describe('prepareCoordinates', () => {
	it('refuses a number in exponent notation, which is not written with a dot', () => {
		expect(refusedMessage(4e-7, 5)).toContain('Latitude');
		expect(refusedMessage(60, -1e-7)).toContain('Longitude');
		expect(refusedMessage(1e21, 5)).toContain('Latitude');
	});

	it('accepts a number that JavaScript writes without an exponent', () => {
		expect(prepareCoordinates(node, 0.00005, -0.00004)).toEqual({
			latitude: '0.0001',
			longitude: '0',
		});
		expect(prepareCoordinates(node, 1.5e1, 60.3913)).toEqual({
			latitude: '15',
			longitude: '60.3913',
		});
	});

	it('carries a carry across several nines', () => {
		expect(prepareCoordinates(node, 59.99995, 9.99999)).toEqual({
			latitude: '60',
			longitude: '10',
		});
		expect(prepareCoordinates(node, -0.99995, -179.99999)).toEqual({
			latitude: '-1',
			longitude: '-180',
		});
	});

	it('accepts dot-decimal text with leading zeros and sends it shortest', () => {
		expect(prepareCoordinates(node, '059.9100', '010.7500')).toEqual({
			latitude: '59.91',
			longitude: '10.75',
		});
	});

	it('refuses text that is not plain dot-decimal, including exponent notation', () => {
		expect(refusedMessage('6e1', 5)).toContain('Latitude');
		expect(refusedMessage('59.', 5)).toContain('Latitude');
		expect(refusedMessage('.5', 5)).toContain('Latitude');
		expect(refusedMessage(' 59.9', 5)).toContain('Latitude');
		expect(refusedMessage(59.9, '5,3')).toContain('Longitude');
	});

	it('refuses non-finite numbers and names the parameter', () => {
		expect(refusedMessage(Number.NaN, 5)).toContain('Latitude');
		expect(refusedMessage(Number.POSITIVE_INFINITY, 5)).toContain('Latitude');
		expect(refusedMessage(60, Number.NEGATIVE_INFINITY)).toContain('Longitude');
	});

	it('refuses a huge value without losing the range check', () => {
		expect(refusedMessage(1e300, 5)).toContain('Latitude');
		expect(refusedMessage(60, '1000000000000000000000')).toContain('Longitude');
	});
});
