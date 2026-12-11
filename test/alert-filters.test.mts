import { describe, expect, it } from 'vitest';
import type { INode } from 'n8n-workflow';
import { alertCurrentPath, alertExamplePath } from '../nodes/MetNorwayWeather/alerts.ts';

const node = { id: 'n', name: 'MET Norway Weather', type: 'n8n-nodes-metno.metNorwayWeather', typeVersion: 1, position: [0, 0], parameters: {} } as INode;

function reader(values: Record<string, string>) {
	return (name: string, fallback = '') => (name in values ? values[name] as string : fallback);
}

describe('alert filters refused before a request (R-AL-01, R-AL-10)', () => {
	it('sends land and marine as geographicDomain and omits an empty domain', () => {
		expect(alertCurrentPath(node, reader({ language: 'en', geographicDomain: 'marine' }))).toBe(
			'/metalerts/2.0/current.json?lang=en&geographicDomain=marine',
		);
		expect(alertCurrentPath(node, reader({ language: 'en', geographicDomain: '' }))).toBe(
			'/metalerts/2.0/current.json?lang=en',
		);
	});

	it('refuses a geographic domain other than land, marine and empty', () => {
		expect(() => alertCurrentPath(node, reader({ language: 'en', geographicDomain: 'sea' }))).toThrow(/Geographic Domain/);
		expect(() => alertCurrentPath(node, reader({ language: 'en', geographicDomain: 'land,marine' }))).toThrow(/Geographic Domain/);
	});

	it('refuses a language other than en and no in the current path and the example path', () => {
		expect(() => alertCurrentPath(node, reader({ language: 'de' }))).toThrow(/Language/);
		expect(() => alertExamplePath(node, 'sv')).toThrow(/Language/);
		expect(alertExamplePath(node, 'no')).toBe('/metalerts/2.0/example.json?lang=no');
	});
});
