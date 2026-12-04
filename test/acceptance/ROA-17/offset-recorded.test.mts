import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { INode } from 'n8n-workflow';

const offsetModule = '../../../nodes/MetNorwayWeather/offset.ts';

const node: INode = {
	id: 'roa-17-test-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function recordedOffset(fixture: string): string {
	const meta = JSON.parse(
		readFileSync(new URL(`../../fixtures/sunrise/${fixture}.meta.json`, import.meta.url), 'utf8'),
	) as { request: { path: string } };
	const match = /[?&]offset=([^&]*)/.exec(meta.request.path);
	if (match === null) throw new Error(`${fixture} records no offset`);
	return match[1];
}

async function loadPrepareOffset(): Promise<(node: INode, offset: string) => string> {
	const module = (await import(offsetModule)) as {
		prepareOffset: (node: INode, offset: string) => string;
	};
	return module.prepareOffset;
}

describe('ROA-17 Offset matches the queries MET answered', () => {
	it('sends +01:00 exactly as recorded in sr-sun-bergen-winter', async () => {
		const prepareOffset = await loadPrepareOffset();
		const recorded = recordedOffset('sr-sun-bergen-winter');
		expect(recorded).toBe('%2B01:00');
		expect(prepareOffset(node, '+01:00')).toBe(recorded);
	});

	it('sends +02:00 exactly as recorded in sr-sun-bergen-summer', async () => {
		const prepareOffset = await loadPrepareOffset();
		const recorded = recordedOffset('sr-sun-bergen-summer');
		expect(recorded).toBe('%2B02:00');
		expect(prepareOffset(node, '+02:00')).toBe(recorded);
	});
});
