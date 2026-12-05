// The Tide operation: the Harbour sent to MET (R-TD-01) and the reading of MET's fixed-column text
// table (R-TD-03, R-TD-04, R-TD-05). A table that cannot be read gives an error, never numbers
// taken from the wrong columns.

import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import type { IDataObject, INode, JsonObject } from 'n8n-workflow';

/** The product of Tidalwater, as R-OUT-04 names it in source. */
export const tideProduct = 'tidalwater/1.1';

/** The message of a body that cannot be read (R-ER-09). */
export const unreadableMessage = 'MET Norway sent a response that could not be read';

/** The numeric fields of an item, in the order of the columns after the time (R-TD-03). */
export const tideFields = [
	'surge',
	'tide',
	'total',
	'surgePercentile0',
	'surgePercentile25',
	'surgePercentile50',
	'surgePercentile75',
	'surgePercentile100',
] as const;

// The column heading line of the table, token for token (R-TD-05).
const headingTokens = ['AAR', 'MND', 'DAG', 'TIM', 'MIN', 'SURGE', 'TIDE', 'TOTAL', '0p', '25p', '50p', '75p', '100p'];

const numberToken = /^-?[0-9]+(?:\.[0-9]+)?$/;

// The line that gives the time of the last update, as MET writes it.
const updatedPattern = /SIST OPPDATERT:\s*([0-9]{4})([0-9]{2})([0-9]{2})\s+([0-9]{2}):([0-9]{2})\s+UTC/;

/** A readable table: its harbour, the time of its last update and one item per data row. */
export interface TideTable {
	harbour: string;
	lastUpdated: string;
	items: IDataObject[];
}

/**
 * Trims the Harbour the user typed and makes it lower case, as MET takes it (R-TD-01). An empty
 * Harbour is refused before any request.
 */
export function prepareHarbour(node: INode, harbour: string): string {
	const name = harbour.trim().toLowerCase();
	if (name === '') {
		throw new NodeOperationError(node, 'Harbour is empty', {
			description: 'Enter the name of a harbour, such as Oslo or Bodø.',
		});
	}
	return name;
}

/** The path of the request for a Harbour, with the Harbour percent-encoded as UTF-8 (R-TD-01). */
export function tidePath(harbour: string): string {
	return `/tidalwater/1.1/?harbor=${encodeURIComponent(harbour)}`;
}

/**
 * Reads MET's text table. Gives undefined when the body is not text, has no column heading line,
 * has no harbour or update line, or has no data row, or when a data row holds a time that is not
 * a real UTC time (R-TD-05). A line that is not a data row, such as one cut off at the end, is
 * left out.
 */
export function readTideTable(body: unknown): TideTable | undefined {
	if (typeof body !== 'string') {
		return undefined;
	}
	const lines = body.split(/\r?\n/);

	const headingAt = lines.findIndex((line) => sameTokens(tokensOf(line), headingTokens));
	if (headingAt < 0) {
		return undefined;
	}
	const rule = lines.findIndex((line) => line.trim().startsWith('====='));
	const harbour = rule < 0 ? '' : (lines[rule + 1] ?? '').trim();
	if (harbour === '') {
		return undefined;
	}
	const lastUpdated = updatedTime(lines);
	if (lastUpdated === undefined) {
		return undefined;
	}

	const items: IDataObject[] = [];
	for (const line of lines.slice(headingAt + 1)) {
		const tokens = tokensOf(line);
		if (tokens.length !== 13 || !tokens.every((token) => numberToken.test(token))) {
			continue;
		}
		const item = tideItem(tokens, harbour, lastUpdated);
		if (item === undefined) {
			return undefined;
		}
		items.push(item);
	}
	return items.length === 0 ? undefined : { harbour, lastUpdated, items };
}

/** The error for a body that cannot be read: an API error with the temporarily-unavailable cause. */
export function unreadableError(node: INode, itemIndex?: number): NodeApiError {
	return new NodeApiError(node, {} as JsonObject, {
		message: unreadableMessage,
		description:
			'The table MET sent for this harbour does not have the layout that the node reads, so no values are given. Try again later.',
		failure: { cause: 'temporarily-unavailable' },
		itemIndex,
	});
}

// The whitespace-separated tokens of a line. A blank line has none.
function tokensOf(line: string): string[] {
	const trimmed = line.trim();
	return trimmed === '' ? [] : trimmed.split(/\s+/);
}

function sameTokens(tokens: string[], expected: string[]): boolean {
	return tokens.length === expected.length && tokens.every((token, index) => token === expected[index]);
}

// The UTC time of the last update, as an ISO 8601 string, or undefined when no such line is valid.
function updatedTime(lines: string[]): string | undefined {
	const match = lines.map((line) => updatedPattern.exec(line)).find((found) => found !== null);
	if (match === undefined || match === null) {
		return undefined;
	}
	return utcTime(match.slice(1, 6).map(Number));
}

// One item of a data row: the 13 tokens are year, month, day, hour, minute and the eight values.
function tideItem(tokens: string[], harbour: string, lastUpdated: string): IDataObject | undefined {
	const [year, month, day, hour, minute] = tokens.slice(0, 5).map(Number) as [
		number,
		number,
		number,
		number,
		number,
	];
	const time = utcTime([year, month, day, hour, minute]);
	if (time === undefined) {
		return undefined;
	}
	const item: IDataObject = { time, harbour, lastUpdated };
	tideFields.forEach((field, index) => {
		item[field] = numberValue(tokens[index + 5] as string);
	});
	item.units = Object.fromEntries(tideFields.map((field) => [field, 'm']));
	return item;
}

// A number as the table gives it. -0.00 is read as 0, so the result is never negative zero.
function numberValue(token: string): number {
	const value = Number(token);
	return value === 0 ? 0 : value;
}

// The ISO 8601 UTC text of year, month, day, hour and minute, or undefined when they are not a real
// time. Whole numbers only; years from 1000 to 9999 so the text has four digits.
function utcTime(values: number[]): string | undefined {
	if (!values.every((value) => Number.isInteger(value))) {
		return undefined;
	}
	const [year, month, day, hour, minute] = values as [number, number, number, number, number];
	const inRange =
		year >= 1000 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
	if (!inRange) {
		return undefined;
	}
	// setUTCFullYear is used, because Date.UTC reads years 0 to 99 as 1900 to 1999.
	const date = new Date(0);
	date.setUTCFullYear(year, month - 1, day);
	date.setUTCHours(hour, minute, 0, 0);
	if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
		return undefined;
	}
	return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}T${pad(hour, 2)}:${pad(minute, 2)}:00Z`;
}

function pad(value: number, width: number): string {
	return String(value).padStart(width, '0');
}
