// Test support for the ROA-95 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. The trigger runs through the session of the ROA-93 acceptance tests:
// poll in trigger mode for a poll, in manual mode for a manual run, with static data kept for the
// whole session and saved as JSON after every run. The clock is vitest's fake Date. Nothing here
// reaches the network.

import { expect } from 'vitest';
import { storedEntries } from '../../../nodes/MetNorwayWeather/store.ts';
import {
	apiBase,
	expectEmitsNothing,
	expectNoFailure,
	expectRequestCount,
	recorded,
	TriggerSession,
} from '../ROA-93/harness.mts';

export {
	exampleEnFile,
	expectApiError,
	expectEmitsNothing,
	expectRequestCount,
	expectSample,
	failing,
	firstExampleId,
	recorded,
	TriggerSession,
} from '../ROA-93/harness.mts';

export const feedFile = 'test/fixtures/metalerts/ma-current-county99.json';
export const examplePath = '/metalerts/2.0/example.json?lang=en';
export const countyOnePath = '/metalerts/2.0/current.json?county=01&lang=en';

const minuteMs = 60_000;

/** County is a value: the County parameter holds it for the runs after this. */
export function setCounty(session: TriggerSession, county: string): void {
	const others = session.settings.filter(([name]) => name !== 'County');
	session.settings = [...others, ['County', county]];
}

/**
 * n8n polls the trigger with County first to last, every 10 minutes from the instant given, and MET
 * answers each with the recorded file. Each poll sends exactly one request, raises nothing and
 * emits nothing.
 */
export async function pollCounties(
	session: TriggerSession,
	first: number,
	last: number,
	from: string,
	file: string,
): Promise<void> {
	const start = Date.parse(from);
	expect(Number.isNaN(start), `${from} is a time`).toBe(false);
	expect(first <= last, `County ${first} comes before County ${last}`).toBe(true);
	for (let county = first; county <= last; county += 1) {
		const countyText = String(county).padStart(2, '0');
		const instant = new Date(start + (county - first) * 10 * minuteMs).toISOString();
		session.setClock(instant);
		setCounty(session, countyText);
		session.answerWith(recorded(file), file);
		const run = await session.poll();
		expect(run.sent.length, `requests sent by the poll with County ${countyText} at ${instant}`).toBe(1);
		expectNoFailure(run);
		expectEmitsNothing(run);
	}
}

/** Every entry of the store in the trigger's static data, of every static data type. */
function entries(session: TriggerSession): Array<{ url: unknown; body: unknown }> {
	return Object.values(session.staticData).flatMap((data) => storedEntries(data));
}

function hasBody(entry: { body: unknown }): boolean {
	return entry.body !== undefined && entry.body !== null;
}

/** N bodies are stored: the entries of the store whose body is kept. */
export function expectBodiesStored(session: TriggerSession, count: number): void {
	expect(entries(session).filter(hasBody).length, 'bodies stored').toBe(count);
}

/**
 * The store keeps, or does not keep, the body of a path and query: the entry whose normalised URL
 * is https://api.met.no/weatherapi followed by them holds a body.
 */
export function expectBodyKept(session: TriggerSession, pathAndQuery: string, kept: boolean): void {
	const url = `${apiBase}${pathAndQuery}`;
	const found = entries(session).some((entry) => entry.url === url && hasBody(entry));
	expect(found, `the store keeps the body of ${pathAndQuery}`).toBe(kept);
}

/** Exactly one request in the last run. */
export function expectOneRequest(session: TriggerSession): void {
	expectRequestCount(session.lastRun(), 1);
}
