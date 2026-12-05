import { NodeOperationError } from 'n8n-workflow';
import type { INode } from 'n8n-workflow';

// The Date of Get Sun Events and Get Moon Events is a calendar day in the form YYYY-MM-DD
// (R-SM-01). The check runs before any request is made.
const dateShape = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Checks the Date of a sun or moon request. An empty Date gives undefined, so no date is sent.
 * Otherwise the Date must be YYYY-MM-DD and a day that exists in the calendar, and it is
 * returned unchanged. Any other Date is refused with an input error, before any request.
 */
export function prepareDate(node: INode, date: string): string | undefined {
	if (date === '') return undefined;

	const match = dateShape.exec(date);
	if (match === null) {
		throw refuse(node, date);
	}

	const [, yearText, monthText, dayText] = match;
	const year = Number(yearText);
	const month = Number(monthText);
	const day = Number(dayText);
	// setUTCFullYear is used, because Date.UTC reads years 0 to 99 as 1900 to 1999.
	const calendarDay = new Date(0);
	calendarDay.setUTCFullYear(year, month - 1, day);
	if (
		calendarDay.getUTCFullYear() !== year ||
		calendarDay.getUTCMonth() !== month - 1 ||
		calendarDay.getUTCDate() !== day
	) {
		throw refuse(node, date);
	}

	return date;
}

function refuse(node: INode, date: string): NodeOperationError {
	return new NodeOperationError(node, `Date "${date}" is not valid: use YYYY-MM-DD, a day of the calendar.`, {
		description: 'Enter the Date as YYYY-MM-DD, for example 2026-12-04, or leave it empty.',
	});
}
