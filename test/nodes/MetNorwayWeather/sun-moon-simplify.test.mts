import { describe, expect, it } from 'vitest';

const simplifyModule = '../../../nodes/MetNorwayWeather/sunMoon.ts';

type Simplify = (body: unknown, operation: 'sun' | 'moon') => Array<Record<string, unknown>>;

async function loadSimplify(): Promise<Simplify> {
	const module = (await import(simplifyModule)) as { simplifySunMoon: Simplify };
	return module.simplifySunMoon;
}

// A sunrise answer in the shape MET gives, with the events given.
function answer(body: string, properties: Record<string, unknown>): unknown {
	return {
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [5.3221, 60.3913] },
		when: { interval: ['2026-12-03T23:28:00Z', '2026-12-04T23:38:00Z'] },
		properties: { body, ...properties },
	};
}

const sunEvents = {
	sunrise: { time: '2026-12-04T09:22+01:00', azimuth: 137.83 },
	sunset: { time: '2026-12-04T15:34+01:00', azimuth: 222.09 },
	solarnoon: { time: '2026-12-04T12:28+01:00', disc_centre_elevation: 7.34, visible: true },
	solarmidnight: { time: '2026-12-04T00:28+01:00', disc_centre_elevation: -51.81, visible: false },
};

describe('simplifySunMoon', () => {
	it('gives the four sun events in a fixed order, whatever order MET uses', async () => {
		const simplifySunMoon = await loadSimplify();
		const reversed = Object.fromEntries(Object.entries(sunEvents).reverse());
		const items = simplifySunMoon(answer('Sun', reversed), 'sun');
		expect(items.map((item) => item.event)).toStrictEqual([
			'sunrise',
			'sunset',
			'solarnoon',
			'solarmidnight',
		]);
	});

	it('gives the four moon events in a fixed order', async () => {
		const simplifySunMoon = await loadSimplify();
		const items = simplifySunMoon(
			answer('Moon', {
				low_moon: { time: '2026-12-04T21:12+01:00', disc_centre_elevation: -44.31, visible: false },
				high_moon: { time: '2026-12-04T08:50+01:00', disc_centre_elevation: 17.39, visible: true },
				moonset: { time: '2026-12-04T13:26+01:00', azimuth: 244.15 },
				moonrise: { time: '2026-12-04T03:56+01:00', azimuth: 111.21 },
				moonphase: 302.98,
			}),
			'moon',
		);
		expect(items.map((item) => item.event)).toStrictEqual([
			'moonrise',
			'moonset',
			'high_moon',
			'low_moon',
		]);
	});

	it('gives each item the body, the coordinates, the interval and MET fields of its event only', async () => {
		const simplifySunMoon = await loadSimplify();
		const items = simplifySunMoon(answer('Sun', sunEvents), 'sun');
		expect(items).toStrictEqual([
			{
				body: 'Sun',
				event: 'sunrise',
				latitude: 60.3913,
				longitude: 5.3221,
				intervalStart: '2026-12-03T23:28:00Z',
				intervalEnd: '2026-12-04T23:38:00Z',
				time: '2026-12-04T09:22+01:00',
				azimuth: 137.83,
			},
			{
				body: 'Sun',
				event: 'sunset',
				latitude: 60.3913,
				longitude: 5.3221,
				intervalStart: '2026-12-03T23:28:00Z',
				intervalEnd: '2026-12-04T23:38:00Z',
				time: '2026-12-04T15:34+01:00',
				azimuth: 222.09,
			},
			{
				body: 'Sun',
				event: 'solarnoon',
				latitude: 60.3913,
				longitude: 5.3221,
				intervalStart: '2026-12-03T23:28:00Z',
				intervalEnd: '2026-12-04T23:38:00Z',
				time: '2026-12-04T12:28+01:00',
				disc_centre_elevation: 7.34,
				visible: true,
			},
			{
				body: 'Sun',
				event: 'solarmidnight',
				latitude: 60.3913,
				longitude: 5.3221,
				intervalStart: '2026-12-03T23:28:00Z',
				intervalEnd: '2026-12-04T23:38:00Z',
				time: '2026-12-04T00:28+01:00',
				disc_centre_elevation: -51.81,
				visible: false,
			},
		]);
	});

	it('keeps null time and azimuth for a sunrise with null values, and gives no timeUtc without a time', async () => {
		const simplifySunMoon = await loadSimplify();
		const [sunrise] = simplifySunMoon(
			answer('Sun', { sunrise: { time: null, azimuth: null } }),
			'sun',
		);
		expect(sunrise).toMatchObject({ event: 'sunrise', time: null, timeUtc: null, azimuth: null });
		expect(Object.keys(sunrise ?? {})).not.toContain('disc_centre_elevation');
		expect(Object.keys(sunrise ?? {})).not.toContain('visible');
	});

	it('gives null time, timeUtc and event fields for a missing event object', async () => {
		const simplifySunMoon = await loadSimplify();
		const items = simplifySunMoon(answer('Sun', { sunrise: sunEvents.sunrise }), 'sun');
		expect(items[1]).toStrictEqual({
			body: 'Sun',
			event: 'sunset',
			latitude: 60.3913,
			longitude: 5.3221,
			intervalStart: '2026-12-03T23:28:00Z',
			intervalEnd: '2026-12-04T23:38:00Z',
			time: null,
			timeUtc: null,
			azimuth: null,
		});
		expect(items[2]).toStrictEqual({
			body: 'Sun',
			event: 'solarnoon',
			latitude: 60.3913,
			longitude: 5.3221,
			intervalStart: '2026-12-03T23:28:00Z',
			intervalEnd: '2026-12-04T23:38:00Z',
			time: null,
			timeUtc: null,
			disc_centre_elevation: null,
			visible: null,
		});
	});

	it('gives no moonphase on the moon items (ROA-19 owns it)', async () => {
		const simplifySunMoon = await loadSimplify();
		const items = simplifySunMoon(
			answer('Moon', { moonrise: { time: '2026-12-04T03:56+01:00', azimuth: 111.21 }, moonphase: 302.98 }),
			'moon',
		);
		for (const item of items) {
			expect(item).not.toHaveProperty('moonphase');
		}
	});

	it('refuses an answer without properties', async () => {
		const simplifySunMoon = await loadSimplify();
		expect(() => simplifySunMoon({ type: 'Feature' }, 'sun')).toThrow();
	});
});
