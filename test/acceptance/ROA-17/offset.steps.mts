import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';

// The module is loaded inside the step, so a missing implementation fails these scenarios
// only, and this file, which every feature run loads, still loads.
const offsetModule = '../../../nodes/MetNorwayWeather/offset.ts';

const node: INode = {
	id: 'roa-17-test-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

Given('Offset is {string}', (world: { data: Record<string, unknown> }, offset: string) => {
	world.data.offset = offset;
});

When(
	'the node prepares the Offset for a request',
	async (world: { data: Record<string, unknown> }) => {
		const { prepareOffset } = (await import(offsetModule)) as {
			prepareOffset: (node: INode, offset: string) => string;
		};
		world.data.prepared = false;
		world.data.produced = undefined;
		world.data.thrown = undefined;
		try {
			world.data.produced = prepareOffset(node, world.data.offset as string);
			world.data.prepared = true;
		} catch (error) {
			world.data.thrown = error;
		}
	},
);

Then('Offset is accepted', (world: { data: Record<string, unknown> }) => {
	expect(world.data.thrown).toBeUndefined();
	expect(world.data.prepared).toBe(true);
	expect(typeof world.data.produced).toBe('string');
});

Then('the query carries {string}', (world: { data: Record<string, unknown> }, query: string) => {
	expect(`offset=${world.data.produced as string}`).toBe(query);
});

Then('Offset is refused with an input error', (world: { data: Record<string, unknown> }) => {
	expect(world.data.thrown).toBeInstanceOf(NodeOperationError);
	expect(world.data.thrown).not.toBeInstanceOf(NodeApiError);
});

Then('no offset is produced for a request', (world: { data: Record<string, unknown> }) => {
	expect(world.data.prepared).toBe(false);
	expect(world.data.produced).toBeUndefined();
});
