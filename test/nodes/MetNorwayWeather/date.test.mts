import { describe, expect, it } from 'vitest';
import { NodeOperationError, type INode } from 'n8n-workflow';

const dateModule = '../../../nodes/MetNorwayWeather/date.ts';

const node: INode = {
	id: 'roa-18-unit-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

async function loadPrepareDate(): Promise<(node: INode, date: string) => string | undefined> {
	const module = (await import(dateModule)) as {
		prepareDate: (node: INode, date: string) => string | undefined;
	};
	return module.prepareDate;
}

describe('prepareDate', () => {
	it('gives no date when the Date is empty, so none is sent', async () => {
		const prepareDate = await loadPrepareDate();
		expect(prepareDate(node, '')).toBeUndefined();
	});

	it.each(['2026-12-04', '2026-02-28', '2028-02-29', '2026-12-31', '0050-01-01'])(
		'accepts %s and sends it unchanged',
		async (date) => {
			const prepareDate = await loadPrepareDate();
			expect(prepareDate(node, date)).toBe(date);
		},
	);

	it.each([
		['2026-12-4', 'day not two digits'],
		['04.12.2026', 'wrong order and separator'],
		['2026-12-04T00:00', 'a time is attached'],
		['2026-02-30', 'not a date in the calendar'],
		['2027-02-29', 'not a leap year'],
		['2026-13-01', 'no thirteenth month'],
		['2026-00-10', 'no month zero'],
		[' 2026-12-04', 'a leading space'],
	])('refuses %s (%s) with an input error', async (date) => {
		const prepareDate = await loadPrepareDate();
		let thrown: unknown;
		try {
			prepareDate(node, date);
		} catch (error) {
			thrown = error;
		}
		expect(thrown).toBeInstanceOf(NodeOperationError);
	});
});
