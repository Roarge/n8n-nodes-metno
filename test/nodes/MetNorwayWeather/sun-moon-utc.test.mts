import { describe, expect, it } from 'vitest';

// R-SM-05 (timeUtc) and R-SM-06 (moonphase) of ROA-19, through the simplifier that the node uses.
const simplifyModule = '../../../nodes/MetNorwayWeather/sunMoon.ts';

type Simplify = (body: unknown, operation: 'sun' | 'moon') => Array<Record<string, unknown>>;

async function loadSimplify(): Promise<Simplify> {
	const module = (await import(simplifyModule)) as { simplifySunMoon: Simplify };
	return module.simplifySunMoon;
}

function answer(body: string, properties: Record<string, unknown>): unknown {
	return {
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [5.3221, 60.3913] },
		when: { interval: ['2026-12-03T23:38:00Z', '2026-12-04T23:38:00Z'] },
		properties: { body, ...properties },
	};
}

// The timeUtc of a sunrise whose time is the given text.
async function utcOf(time: string): Promise<unknown> {
	const simplifySunMoon = await loadSimplify();
	const [sunrise] = simplifySunMoon(answer('Sun', { sunrise: { time, azimuth: 1 } }), 'sun');
	return sunrise?.timeUtc;
}

describe('timeUtc of a Sun or Moon item', () => {
	it.each([
		['2026-12-04T09:22+01:00', '2026-12-04T08:22:00Z'],
		['2026-12-04T05:35+00:00', '2026-12-04T05:35:00Z'],
		['2026-12-04T22:15-10:00', '2026-12-05T08:15:00Z'],
		['2026-12-04T06:05+05:45', '2026-12-04T00:20:00Z'],
		['2026-12-04T09:22:30+01:00', '2026-12-04T08:22:30Z'],
		['2026-12-04T00:28+01:00', '2026-12-03T23:28:00Z'],
		['2026-12-04T09:22Z', '2026-12-04T09:22:00Z'],
		['2026-06-21T04:09+02:00', '2026-06-21T02:09:00Z'],
		['2026-06-21T01:40+02:00', '2026-06-20T23:40:00Z'],
		['2026-12-31T23:30-01:00', '2027-01-01T00:30:00Z'],
	])('converts %s to %s', async (time, expected) => {
		expect(await utcOf(time)).toBe(expected);
	});

	it('gives null when the time is not in a form it can convert', async () => {
		expect(await utcOf('not a time')).toBeNull();
	});

	it('keeps time unchanged next to timeUtc', async () => {
		const simplifySunMoon = await loadSimplify();
		const [sunrise] = simplifySunMoon(answer('Sun', { sunrise: { time: '2026-12-04T09:22+01:00' } }), 'sun');
		expect(sunrise?.time).toBe('2026-12-04T09:22+01:00');
	});

	it('gives timeUtc on every moon item that has a time', async () => {
		const simplifySunMoon = await loadSimplify();
		const items = simplifySunMoon(
			answer('Moon', {
				moonrise: { time: '2026-12-04T03:56+01:00', azimuth: 111.21 },
				moonset: { time: '2026-12-04T13:26+01:00', azimuth: 244.15 },
				high_moon: { time: '2026-12-04T08:50+01:00', disc_centre_elevation: 17.39, visible: true },
				low_moon: { time: '2026-12-04T21:12+01:00', disc_centre_elevation: -44.31, visible: false },
			}),
			'moon',
		);
		expect(items.map((item) => item.timeUtc)).toStrictEqual([
			'2026-12-04T02:56:00Z',
			'2026-12-04T12:26:00Z',
			'2026-12-04T07:50:00Z',
			'2026-12-04T20:12:00Z',
		]);
	});
});

describe('moonphase of the moon items', () => {
	async function phasesOf(moonphase: unknown): Promise<Array<Record<string, unknown>>> {
		const simplifySunMoon = await loadSimplify();
		return simplifySunMoon(
			answer('Moon', {
				moonrise: { time: '2026-12-04T03:56+01:00', azimuth: 111.21 },
				moonset: { time: '2026-12-04T13:26+01:00', azimuth: 244.15 },
				high_moon: { time: '2026-12-04T08:50+01:00', disc_centre_elevation: 17.39, visible: true },
				low_moon: { time: '2026-12-04T21:12+01:00', disc_centre_elevation: -44.31, visible: false },
				moonphase,
			}),
			'moon',
		);
	}

	it('reads a bare number on each of the four items', async () => {
		const items = await phasesOf(302.98);
		expect(items).toHaveLength(4);
		for (const item of items) {
			expect(item.moonphase).toBe(302.98);
		}
	});

	it('reads the value of an object on each of the four items', async () => {
		const items = await phasesOf({ value: 288.54 });
		expect(items).toHaveLength(4);
		for (const item of items) {
			expect(item.moonphase).toBe(288.54);
		}
	});

	it('leaves moonphase out when MET sends no usable form', async () => {
		for (const item of await phasesOf(null)) {
			expect(item).not.toHaveProperty('moonphase');
		}
		for (const item of await phasesOf({ value: 'high' })) {
			expect(item).not.toHaveProperty('moonphase');
		}
	});

	it('gives no moonphase on the sun items', async () => {
		const simplifySunMoon = await loadSimplify();
		const items = simplifySunMoon(
			answer('Sun', { sunrise: { time: '2026-12-04T09:22+01:00', azimuth: 1 }, moonphase: 302.98 }),
			'sun',
		);
		for (const item of items) {
			expect(item).not.toHaveProperty('moonphase');
		}
	});
});
