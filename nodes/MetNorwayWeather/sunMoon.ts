// Turns a Sunrise answer into the four simplified items of one request, in a fixed order, one per
// event (R-SM-03, R-SM-04). Each item holds the body, the coordinates and the interval of the
// answer, and the fields MET gives for its event. An event whose object is missing or has null
// values still gives its item: its time and timeUtc are null, and so is each of its event fields
// (R-SM-04). An event with a time gets timeUtc, the same instant in UTC with seconds (R-SM-05).
// A moon item gets moonphase as a number of degrees, read from a bare number or from an object
// with value (R-SM-06).

import type { IDataObject } from 'n8n-workflow';

export type SunMoonOperation = 'sun' | 'moon';

/** The product of Get Sun Events and Get Moon Events, as R-OUT-04 names it in source (by path and version). */
export const sunriseProduct = 'sunrise/3.0';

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

// MET's local time: a date, a time with hours and minutes, optional seconds, and an offset or Z.
const timePattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Turns a MET time such as `2026-12-04T09:22+01:00` into the same instant in ISO 8601 UTC with
 * seconds, such as `2026-12-04T08:22:00Z`. Gives null when the time is not in that form or is not
 * a real date and time.
 */
export function timeToUtc(time: unknown): string | null {
	if (typeof time !== 'string') {
		return null;
	}
	const match = timePattern.exec(time);
	if (match === null) {
		return null;
	}
	const [, yearText, monthText, dayText, hourText, minuteText, secondText = '0', zone] = match;
	const year = Number(yearText);
	const month = Number(monthText);
	const day = Number(dayText);
	const hour = Number(hourText);
	const minute = Number(minuteText);
	const second = Number(secondText);
	// setUTCFullYear is used, because Date.UTC reads years 0 to 99 as 1900 to 1999.
	const local = new Date(0);
	local.setUTCFullYear(year, month - 1, day);
	if (
		local.getUTCFullYear() !== year ||
		local.getUTCMonth() !== month - 1 ||
		local.getUTCDate() !== day ||
		hour > 23 ||
		minute > 59 ||
		second > 59
	) {
		return null;
	}
	let offsetMinutes = 0;
	if (zone !== 'Z') {
		const offsetHours = Number(zone.slice(1, 3));
		const offsetMins = Number(zone.slice(4, 6));
		if (offsetHours > 23 || offsetMins > 59) {
			return null;
		}
		const size = offsetHours * 60 + offsetMins;
		offsetMinutes = zone.startsWith('-') ? -size : size;
	}
	local.setUTCHours(hour, minute, second, 0);
	const instant = new Date(local.getTime() - offsetMinutes * 60000);
	return instant.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Reads the moon phase in either form MET uses: a bare number of degrees, or an object with a
 * numeric `value` (R-SM-06). Gives null for any other form, including a missing one.
 */
export function moonphaseOf(value: unknown): number | null {
	const degrees = isObject(value) ? value.value : value;
	return typeof degrees === 'number' && Number.isFinite(degrees) ? degrees : null;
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
		} else {
			item.timeUtc = timeToUtc(met.time);
		}
		if (operation === 'moon') {
			const phase = moonphaseOf(properties.moonphase);
			if (phase !== null) {
				item.moonphase = phase;
			}
		}
		return item;
	});
}
