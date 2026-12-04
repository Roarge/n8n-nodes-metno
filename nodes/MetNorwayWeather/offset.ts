import { NodeOperationError, type INode } from 'n8n-workflow';

// The Offset of Get Sun Events and Get Moon Events is the time zone in which MET gives event
// times. MET does not check it, so the node checks it before any request is made.

// A sign, two hour digits, a colon and two minute digits. The range check follows.
const offsetShape = /^([+-])(\d{2}):(\d{2})$/;

// The smallest and largest offsets, in minutes east of GMT (-12:00 and +15:00).
const minimumMinutes = -12 * 60;
const maximumMinutes = 15 * 60;

/**
 * Checks an Offset typed by the user and returns the value that follows `offset=` in the
 * query. A plus sign becomes %2B, as in the requests MET answered. Any other Offset is
 * refused with an input error, before any request is made.
 */
export function prepareOffset(node: INode, offset: string): string {
	const match = offsetShape.exec(offset);
	if (match === null) {
		throw refuse(node, offset, 'use the form +HH:MM or -HH:MM');
	}

	const [, sign, hours, minutes] = match;
	const minutesEastOfGmt = Number(hours) * 60 + Number(minutes);
	if (Number(minutes) > 59) {
		throw refuse(node, offset, 'minutes must be 00 to 59');
	}
	if (sign === '-' && minutesEastOfGmt === 0) {
		throw refuse(node, offset, 'write GMT as +00:00');
	}

	const signed = sign === '-' ? -minutesEastOfGmt : minutesEastOfGmt;
	if (signed < minimumMinutes || signed > maximumMinutes) {
		throw refuse(node, offset, 'the offset must be from -12:00 to +15:00');
	}

	return offset.startsWith('+') ? `%2B${offset.slice(1)}` : offset;
}

function refuse(node: INode, offset: string, advice: string): NodeOperationError {
	return new NodeOperationError(node, `Offset "${offset}" is not valid: ${advice}.`, {
		description: 'Enter the Offset as +HH:MM or -HH:MM, from -12:00 to +15:00.',
	});
}
