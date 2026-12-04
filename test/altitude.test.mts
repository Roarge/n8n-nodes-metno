import { NodeApiError, NodeError } from 'n8n-workflow';
import type { INode } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { prepareAltitude } from '../nodes/MetNorwayWeather/altitude.ts';

const node: INode = {
	id: 'unit-test-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function refusedMessage(altitude: number | string): string {
	try {
		prepareAltitude(node, altitude);
	} catch (error) {
		expect(error).toBeInstanceOf(NodeError);
		expect(error).not.toBeInstanceOf(NodeApiError);
		return (error as Error).message;
	}
	throw new Error('expected the altitude to be refused');
}

describe('prepareAltitude', () => {
	it('returns undefined for an Altitude that is not set, or left empty', () => {
		expect(prepareAltitude(node, undefined)).toBeUndefined();
		expect(prepareAltitude(node, '')).toBeUndefined();
	});

	it('accepts dot-decimal text as well as numbers', () => {
		expect(prepareAltitude(node, '12')).toBe('12');
		expect(prepareAltitude(node, '-3.5')).toBe('-4');
		expect(prepareAltitude(node, '0012.4')).toBe('12');
	});

	it('sends zero without a minus sign, including for a small negative fraction', () => {
		expect(prepareAltitude(node, -0.4)).toBe('0');
		expect(prepareAltitude(node, -0)).toBe('0');
	});

	it('rounds a number written in exponent notation', () => {
		expect(prepareAltitude(node, 1.2e3)).toBe('1200');
		expect(prepareAltitude(node, 9e3)).toBe('9000');
	});

	it('refuses a value that is out of range only after rounding, and names the Altitude', () => {
		expect(refusedMessage(9000.5)).toContain('Altitude');
		expect(refusedMessage(-500.5)).toContain('Altitude');
		expect(refusedMessage(-501)).toContain('Altitude');
	});

	it('refuses values that are not finite numbers', () => {
		expect(refusedMessage(Number.NaN)).toContain('Altitude');
		expect(refusedMessage(Number.POSITIVE_INFINITY)).toContain('Altitude');
		expect(refusedMessage(Number.NEGATIVE_INFINITY)).toContain('Altitude');
	});

	it('refuses text that is not plain dot-decimal', () => {
		expect(refusedMessage('12,5')).toContain('Altitude');
		expect(refusedMessage('6e1')).toContain('Altitude');
		expect(refusedMessage('12.')).toContain('Altitude');
		expect(refusedMessage(' 12')).toContain('Altitude');
		expect(refusedMessage('+12')).toContain('Altitude');
		expect(refusedMessage('abc')).toContain('Altitude');
	});
});
