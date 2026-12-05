// Turns a Sunrise answer into the four simplified items of one request, in a fixed order, one per
// event (R-SM-03, R-SM-04). Each item holds the body, the coordinates and the interval of the
// answer, and the fields MET gives for its event. An event whose object is missing or has null
// values still gives its item: its time and timeUtc are null, and so is each of its event fields
// (R-SM-04). timeUtc is only null here; its value for an event with a time is ROA-19.

import type { IDataObject } from 'n8n-workflow';

export type SunMoonOperation = 'sun' | 'moon';

interface EventSpec {
	event: string;
	// The fields MET gives for the event, which its item holds even when MET leaves them out.
	fields: string[];
}

// Rise and set events have an azimuth. Noon, midnight and the high and low moon have a disc
// centre elevation and a visible flag.
const sunEvents: EventSpec[] = [
	{ event: 'sunrise', fields: ['azimuth'] },
	{ event: 'sunset', fields: ['azimuth'] },
	{ event: 'solarnoon', fields: ['disc_centre_elevation', 'visible'] },
	{ event: 'solarmidnight', fields: ['disc_centre_elevation', 'visible'] },
];

const moonEvents: EventSpec[] = [
	{ event: 'moonrise', fields: ['azimuth'] },
	{ event: 'moonset', fields: ['azimuth'] },
	{ event: 'high_moon', fields: ['disc_centre_elevation', 'visible'] },
	{ event: 'low_moon', fields: ['disc_centre_elevation', 'visible'] },
];

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Returns the four items of a sun or moon answer, in the order the events are named in R-SM-03,
 * without `source`. Throws when the answer has no properties.
 */
export function simplifySunMoon(body: unknown, operation: SunMoonOperation): IDataObject[] {
	if (!isObject(body) || !isObject(body.properties)) {
		throw new Error('The answer from MET Norway has no sun or moon events');
	}
	const { properties } = body;
	const geometry = isObject(body.geometry) ? body.geometry : {};
	const coordinates: unknown[] = Array.isArray(geometry.coordinates) ? geometry.coordinates : [];
	const when = isObject(body.when) ? body.when : {};
	const interval: unknown[] = Array.isArray(when.interval) ? when.interval : [];
	const bodyName =
		typeof properties.body === 'string' ? properties.body : operation === 'sun' ? 'Sun' : 'Moon';
	const events = operation === 'sun' ? sunEvents : moonEvents;

	return events.map(({ event, fields }) => {
		const item: IDataObject = {
			body: bodyName,
			event,
			latitude: (coordinates[1] ?? null) as IDataObject[string],
			longitude: (coordinates[0] ?? null) as IDataObject[string],
			intervalStart: (interval[0] ?? null) as IDataObject[string],
			intervalEnd: (interval[1] ?? null) as IDataObject[string],
		};

		const met = isObject(properties[event]) ? (properties[event] as Record<string, unknown>) : {};
		for (const [key, value] of Object.entries(met)) {
			item[key] = value as IDataObject[string];
		}
		for (const field of fields) {
			if (!Object.prototype.hasOwnProperty.call(item, field)) {
				item[field] = null;
			}
		}
		if (met.time === undefined || met.time === null) {
			item.time = null;
			item.timeUtc = null;
		}
		return item;
	});
}
