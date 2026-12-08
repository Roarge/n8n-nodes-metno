import { describe, expect, it } from 'vitest';

const sourceModule = '../../../nodes/MetNorwayWeather/source.ts';

interface SourceModule {
	buildSource: (options: {
		receivedAt: number;
		headers: Record<string, unknown>;
		product: string;
	}) => Record<string, unknown>;
	httpDateToIso: (value: unknown) => string | null;
	creditSource: Record<string, unknown>;
}

async function loadModule(): Promise<SourceModule> {
	return (await import(sourceModule)) as SourceModule;
}

// 2026-12-03T21:18:29Z in milliseconds since 1970.
const receivedAt = Date.parse('2026-12-03T21:18:29Z');

describe('httpDateToIso', () => {
	it('gives the UTC instant of an HTTP date without fractions of a second', async () => {
		const { httpDateToIso } = await loadModule();
		expect(httpDateToIso('Thu, 03 Dec 2026 21:48:52 GMT')).toBe('2026-12-03T21:48:52Z');
	});

	it('gives null for a header that is missing', async () => {
		const { httpDateToIso } = await loadModule();
		expect(httpDateToIso(undefined)).toBeNull();
		expect(httpDateToIso('')).toBeNull();
	});

	it.each(['0', '-1', 'soon', '2026-12-03T21:48:52Z', 'Thu, 31 Feb 2026 21:48:52 GMT', 'Thu, 03 Dec 2026 21:48:52 CET'])(
		'gives null for %s, which is not an HTTP date',
		async (value) => {
			const { httpDateToIso } = await loadModule();
			expect(httpDateToIso(value)).toBeNull();
		},
	);
});

describe('buildSource', () => {
	it('gives the receipt time, the header times, the store flag, the product and the credit', async () => {
		const { buildSource } = await loadModule();
		const source = buildSource({
			receivedAt,
			headers: {
				date: 'Thu, 03 Dec 2026 21:18:28 GMT',
				expires: 'Thu, 03 Dec 2026 21:48:52 GMT',
				'last-modified': 'Thu, 03 Dec 2026 21:18:28 GMT',
			},
			product: 'locationforecast/2.0',
		});
		expect(source).toStrictEqual({
			fetchedAt: '2026-12-03T21:18:29.000Z',
			revalidatedAt: null,
			expires: '2026-12-03T21:48:52Z',
			lastModified: '2026-12-03T21:18:28Z',
			fromStore: false,
			product: 'locationforecast/2.0',
			attribution: 'Data from MET Norway',
			licenceUrl: 'https://api.met.no/license_data.html',
		});
	});

	it('does not take fetchedAt from the Date header', async () => {
		const { buildSource } = await loadModule();
		const source = buildSource({
			receivedAt,
			headers: { date: 'Thu, 03 Dec 2026 21:18:37 GMT' },
			product: 'locationforecast/2.0',
		});
		expect(Date.parse(source.fetchedAt as string)).toBe(receivedAt);
	});

	it('gives null for Expires and Last-Modified when MET sends neither', async () => {
		const { buildSource } = await loadModule();
		const source = buildSource({ receivedAt, headers: { 'content-type': 'application/json' }, product: 'p/1' });
		expect(source.expires).toBeNull();
		expect(source.lastModified).toBeNull();
	});

	it('reads the header names without regard to case', async () => {
		const { buildSource } = await loadModule();
		const source = buildSource({
			receivedAt,
			headers: { Expires: 'Thu, 03 Dec 2026 21:23:21 GMT', 'LAST-MODIFIED': 'Thu, 03 Dec 2026 20:51:43 GMT' },
			product: 'p/1',
		});
		expect(source.expires).toBe('2026-12-03T21:23:21Z');
		expect(source.lastModified).toBe('2026-12-03T20:51:43Z');
	});

	it('never holds derived or derivedNote, which Forecast items do not have', async () => {
		const { buildSource } = await loadModule();
		const source = buildSource({ receivedAt, headers: {}, product: 'locationforecast/2.0' });
		expect(Object.keys(source)).not.toContain('derived');
		expect(Object.keys(source)).not.toContain('derivedNote');
	});
});

describe('creditSource', () => {
	it('holds only the attribution and the licence link', async () => {
		const { creditSource } = await loadModule();
		expect(creditSource).toStrictEqual({
			attribution: 'Data from MET Norway',
			licenceUrl: 'https://api.met.no/license_data.html',
		});
	});
});

describe('sunMoonItemSource', () => {
	it('adds timeUtc as the derived field, with the note of R-OUT-06, to the full source', async () => {
		const module = (await import(sourceModule)) as {
			sunMoonItemSource: (source: Record<string, unknown>) => Record<string, unknown>;
		};
		const source = {
			fetchedAt: '2026-12-03T21:21:00Z',
			product: 'sunrise/3.0',
			attribution: 'Data from MET Norway',
		};
		expect(module.sunMoonItemSource(source)).toStrictEqual({
			...source,
			derived: ['timeUtc'],
			derivedNote:
				'Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway.',
		});
	});
});

describe('sunMoonItemSource and oceanItemSource with the item held', () => {
	const note =
		'Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway.';

	it('names timeUtc only when the item holds it (R-OUT-03, R-OUT-06)', async () => {
		const module = (await import(sourceModule)) as {
			sunMoonItemSource: (source: Record<string, unknown>, item?: Record<string, unknown>) => Record<string, unknown>;
		};
		const source = { product: 'sunrise/3.0', attribution: 'Data from MET Norway' };
		expect(module.sunMoonItemSource(source, { event: 'sunrise', time: '2026-12-04T09:22+01:00' })).toStrictEqual(source);
		expect(module.sunMoonItemSource(source, { event: 'sunrise', timeUtc: '2026-12-04T08:22:00Z' })).toStrictEqual({
			...source,
			derived: ['timeUtc'],
			derivedNote: note,
		});
	});

	it('names snapped only when the item holds it (R-OUT-03, R-OUT-06)', async () => {
		const module = (await import(sourceModule)) as {
			oceanItemSource: (source: Record<string, unknown>, item?: Record<string, unknown>) => Record<string, unknown>;
		};
		const source = { product: 'oceanforecast/2.0' };
		expect(module.oceanItemSource(source, { sea_water_temperature: 9.4 })).toStrictEqual(source);
		expect(module.oceanItemSource(source, { snapped: false })).toStrictEqual({
			...source,
			derived: ['snapped'],
			derivedNote: note,
		});
	});
});
