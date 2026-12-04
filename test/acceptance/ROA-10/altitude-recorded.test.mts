import { readFileSync } from 'node:fs';
import type { INode } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

// The first load of the module, with n8n-workflow, can take several seconds on a cold start.
const altitudeModule = '../../../nodes/MetNorwayWeather/altitude.ts';

const node: INode = {
	id: 'roa-10-test-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function recordedAltitude(fixture: string): string {
	const meta = JSON.parse(
		readFileSync(
			new URL(`../../fixtures/locationforecast/${fixture}.meta.json`, import.meta.url),
			'utf8',
		),
	) as { request: { path: string } };
	const match = /[?&]altitude=([^&]*)/.exec(meta.request.path);
	if (match === null) throw new Error(`${fixture} records no altitude`);
	return match[1];
}

describe('ROA-10 Altitude matches the query MET accepted', () => {
	it('sends altitude 12 exactly as recorded in lf-compact-bergen', async () => {
		const { prepareAltitude } = (await import(altitudeModule)) as {
			prepareAltitude: (node: INode, altitude: number | string | undefined) => string | undefined;
		};
		const recorded = recordedAltitude('lf-compact-bergen');
		expect(recorded).toBe('12');
		expect(prepareAltitude(node, 12)).toBe(recorded);
	}, 30_000);
});
