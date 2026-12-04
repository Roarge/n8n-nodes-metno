import { describe, expect, it } from 'vitest';
import { NodeOperationError, type INode } from 'n8n-workflow';

const offsetModule = '../../../nodes/MetNorwayWeather/offset.ts';

const node: INode = {
	id: 'roa-17-unit-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

async function loadPrepareOffset(): Promise<(node: INode, offset: string) => string> {
	const module = (await import(offsetModule)) as {
		prepareOffset: (node: INode, offset: string) => string;
	};
	return module.prepareOffset;
}

describe('prepareOffset boundaries', () => {
	it.each([
		['+14:59', '%2B14:59'],
		['+15:00', '%2B15:00'],
		['-12:00', '-12:00'],
		['-00:30', '-00:30'],
		['+00:30', '%2B00:30'],
		['+00:00', '%2B00:00'],
	])('accepts %s and sends %s', async (offset, sent) => {
		const prepareOffset = await loadPrepareOffset();
		expect(prepareOffset(node, offset)).toBe(sent);
	});

	it.each([
		['-00:00'],
		['+15:01'],
		['-12:01'],
		['-13:00'],
		['+01:60'],
		[' +01:00'],
		['+01:00 '],
		['+01:00\n'],
		['+01:0a'],
		[''],
	])('refuses %j with a NodeOperationError', async (offset) => {
		const prepareOffset = await loadPrepareOffset();
		let thrown: unknown;
		try {
			prepareOffset(node, offset);
		} catch (error) {
			thrown = error;
		}
		expect(thrown).toBeInstanceOf(NodeOperationError);
	});
});
