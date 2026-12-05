import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NodeOperationError, type INode } from 'n8n-workflow';

const tideModule = '../../../nodes/MetNorwayWeather/tide.ts';

const node: INode = {
	id: 'roa-29-unit-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

const oslo = readFileSync(new URL('../../fixtures/tidalwater/tw-harbor-oslo.txt', import.meta.url), 'utf8');

interface TideTable {
	harbour: string;
	lastUpdated: string;
	items: Array<Record<string, unknown>>;
}

interface TideModule {
	prepareHarbour: (node: INode, harbour: string) => string;
	tidePath: (harbour: string) => string;
	readTideTable: (body: unknown) => TideTable | undefined;
}

async function loadTide(): Promise<TideModule> {
	return (await import(tideModule)) as TideModule;
}

// The lines of the recording, joined back with line feeds, with one line changed by `change`.
function bodyWith(change: (lines: string[]) => string[]): string {
	return change(oslo.split('\n')).join('\n');
}

describe('prepareHarbour', () => {
	it.each([
		['oslo', 'oslo'],
		['OSLO  ', 'oslo'],
		[' Bodø ', 'bodø'],
		['Ny-Ålesund', 'ny-ålesund'],
	])('gives %j as %j', async (typed, sent) => {
		const { prepareHarbour } = await loadTide();
		expect(prepareHarbour(node, typed)).toBe(sent);
	});

	it('refuses an empty Harbour with an input error', async () => {
		const { prepareHarbour } = await loadTide();
		expect(() => prepareHarbour(node, '   ')).toThrow(NodeOperationError);
	});
});

describe('tidePath', () => {
	it.each([
		['oslo', '/tidalwater/1.1/?harbor=oslo'],
		['bodø', '/tidalwater/1.1/?harbor=bod%C3%B8'],
		['ny-ålesund', '/tidalwater/1.1/?harbor=ny-%C3%A5lesund'],
	])('sends %j as %j', async (harbour, path) => {
		const { tidePath } = await loadTide();
		expect(tidePath(harbour)).toBe(path);
	});
});

describe('readTideTable', () => {
	it('reads the recorded table for Oslo', async () => {
		const { readTideTable } = await loadTide();
		const table = readTideTable(oslo) as TideTable;
		expect(table.harbour).toBe('OSLO');
		expect(table.lastUpdated).toBe('2026-12-03T21:03:00Z');
		expect(table.items).toHaveLength(721);
		expect(table.items[0]).toMatchObject({
			time: '2026-12-03T00:00:00Z',
			surge: 0.15,
			tide: 0.25,
			total: 0.4,
			surgePercentile0: 0.1,
			surgePercentile25: 0.15,
			surgePercentile50: 0.15,
			surgePercentile75: 0.15,
			surgePercentile100: 0.2,
		});
		expect(table.items[720]).toMatchObject({ time: '2026-12-08T00:00:00Z', surgePercentile0: -0.21 });
	});

	it('gives every numeric field as a number, with -0.00 read as positive zero', async () => {
		const { readTideTable } = await loadTide();
		const table = readTideTable(oslo) as TideTable;
		const item = table.items.find((candidate) => candidate.time === '2026-12-03T04:50:00Z') as Record<
			string,
			unknown
		>;
		expect(Object.is(item.total, 0)).toBe(true);
		for (const field of ['surge', 'tide', 'total', 'surgePercentile0', 'surgePercentile100']) {
			expect(typeof item[field]).toBe('number');
		}
	});

	it('gives the units m for every numeric field', async () => {
		const { readTideTable } = await loadTide();
		const table = readTideTable(oslo) as TideTable;
		expect(table.items[0]?.units).toStrictEqual({
			surge: 'm',
			tide: 'm',
			total: 'm',
			surgePercentile0: 'm',
			surgePercentile25: 'm',
			surgePercentile50: 'm',
			surgePercentile75: 'm',
			surgePercentile100: 'm',
		});
	});

	it('ignores a line with fewer than 13 numeric tokens at the end', async () => {
		const { readTideTable } = await loadTide();
		const lines = oslo.split('\n').slice(0, 11);
		const table = readTideTable([...lines, ' 2026  12   3   0  20   0.16'].join('\n')) as TideTable;
		expect(table.items.map((item) => item.time)).toStrictEqual(['2026-12-03T00:00:00Z', '2026-12-03T00:10:00Z']);
	});

	it.each([
		['no heading line', bodyWith((lines) => lines.filter((_, index) => index !== 8))],
		['a heading with SUM for TOTAL', bodyWith((lines) => lines.map((line) => line.replace('TOTAL', 'SUM')))],
		['a heading without 100p', bodyWith((lines) => lines.map((line) => line.replace('100p', '')))],
		['no data rows', oslo.split('\n').slice(0, 9).join('\n')],
		['no ===== line', bodyWith((lines) => lines.map((line) => line.replace('=====', '-----')))],
		['no SIST OPPDATERT line', bodyWith((lines) => lines.map((line) => line.replace('SIST OPPDATERT', 'UPDATED')))],
		['an empty harbour line', bodyWith((lines) => lines.map((line) => (line.trim() === 'OSLO' ? '' : line)))],
		['a month of 13', bodyWith((lines) => lines.map((line) => line.replace('2026  12   3   0   0', '2026  13   3   0   0')))],
		['a day of 31 February', bodyWith((lines) => lines.map((line) => line.replace('2026  12   3   0   0', '2026   2  31   0   0')))],
		['a fractional minute', bodyWith((lines) => lines.map((line) => line.replace('2026  12   3   0  10', '2026  12   3   0 10.5')))],
	])('refuses a body with %s', async (_, body) => {
		const { readTideTable } = await loadTide();
		expect(readTideTable(body)).toBeUndefined();
	});

	it('refuses a body that is not text', async () => {
		const { readTideTable } = await loadTide();
		expect(readTideTable({ surge: 0.1 })).toBeUndefined();
		expect(readTideTable(undefined)).toBeUndefined();
	});
});
