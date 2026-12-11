import { NodeOperationError } from 'n8n-workflow';
import type { INode } from 'n8n-workflow';

/** The coordinate texts that go into a request, in the form MET receives them. */
export interface PreparedCoordinates {
	latitude: string;
	longitude: string;
}

// MET allows at most four decimals in a coordinate (R-CO-01).
const decimalPlaces = 4;

// Plain dot-decimal text: optional minus sign, digits, and optionally a dot and more digits.
const plainDecimal = /^-?\d+(\.\d+)?$/;

// Exponent notation, as JavaScript writes very large and very small numbers.
const exponentForm = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/;

/**
 * Rounds latitude and longitude to four decimals, halves away from zero, and checks the rounded
 * values against their ranges (R-CO-01 to R-CO-03). Returns the texts to send in a request.
 * Throws an input error naming the parameter when a value is refused, before any request.
 */
export function prepareCoordinates(
	node: INode,
	latitude: number | string,
	longitude: number | string,
): PreparedCoordinates {
	return {
		latitude: prepareCoordinate(node, 'Latitude', latitude, 90),
		longitude: prepareCoordinate(node, 'Longitude', longitude, 180),
	};
}

function prepareCoordinate(
	node: INode,
	parameter: string,
	value: number | string,
	limit: number,
): string {
	const decimal = coordinateDecimal(value);
	if (decimal === undefined) {
		throw new NodeOperationError(
			node,
			`${parameter} must be a finite number written with a dot as the decimal separator, ` +
				'such as 59.9139',
		);
	}
	const rounded = roundToDecimalPlaces(decimal, decimalPlaces);
	if (Math.abs(Number(rounded)) > limit) {
		throw new NodeOperationError(
			node,
			`${parameter} must be from -${limit} to ${limit} once rounded to four decimals, ` +
				`got ${rounded}`,
		);
	}
	return rounded;
}

/**
 * The plain decimal text of a coordinate, or undefined when the value is refused. A number whose
 * shortest form is written with an exponent, such as 5.55e-17 or 1e+21, is not written with a dot
 * as the decimal separator (R-CO-03), so it is refused rather than expanded.
 */
function coordinateDecimal(value: number | string): string | undefined {
	if (typeof value === 'number' && exponentForm.test(String(value))) return undefined;
	return toPlainDecimal(value);
}

/**
 * Returns the plain decimal text of a value, without exponent notation, or undefined when the
 * value is not a finite number written with a dot. A number is written in its shortest form,
 * which is the form JavaScript gives for the number.
 */
export function toPlainDecimal(value: number | string): string | undefined {
	if (typeof value === 'number') {
		if (!Number.isFinite(value)) return undefined;
		return expandExponent(String(value));
	}
	if (typeof value === 'string' && plainDecimal.test(value)) return value;
	return undefined;
}

function expandExponent(text: string): string {
	const match = exponentForm.exec(text);
	if (!match) return text;
	const [, sign, integerDigits, fractionDigits = '', exponentText] = match;
	const digits = integerDigits + fractionDigits;
	const pointPosition = integerDigits.length + Number(exponentText);
	let body: string;
	if (pointPosition <= 0) {
		body = `0.${'0'.repeat(-pointPosition)}${digits}`;
	} else if (pointPosition >= digits.length) {
		body = digits + '0'.repeat(pointPosition - digits.length);
	} else {
		body = `${digits.slice(0, pointPosition)}.${digits.slice(pointPosition)}`;
	}
	return `${sign}${body}`;
}

/**
 * Rounds plain decimal text to a number of decimal places, halves away from zero, working on
 * the digits themselves so that no binary rounding takes part. Returns the shortest form: no
 * trailing zeros, no decimal point without digits after it, and no minus sign on zero.
 */
export function roundToDecimalPlaces(text: string, places: number): string {
	const negative = text.startsWith('-');
	const unsigned = negative ? text.slice(1) : text;
	const [integerPart, fractionPart = ''] = unsigned.split('.');
	let digits = integerPart + fractionPart.slice(0, places).padEnd(places, '0');
	if (fractionPart.length > places && fractionPart.charAt(places) >= '5') {
		digits = incrementDigits(digits);
	}
	const cut = digits.length - places;
	return formatDecimal(negative, digits.slice(0, cut), digits.slice(cut));
}

/** Adds one to a string of decimal digits, growing it when every digit is a nine. */
function incrementDigits(digits: string): string {
	const chars = digits.split('');
	for (let index = chars.length - 1; index >= 0; index--) {
		if (chars[index] !== '9') {
			chars[index] = String(Number(chars[index]) + 1);
			return chars.join('');
		}
		chars[index] = '0';
	}
	return `1${chars.join('')}`;
}

function formatDecimal(negative: boolean, integerDigits: string, fractionDigits: string): string {
	const integer = integerDigits.replace(/^0+(?=\d)/, '');
	const fraction = fractionDigits.replace(/0+$/, '');
	const isZero = integer === '0' && fraction === '';
	const body = fraction === '' ? integer : `${integer}.${fraction}`;
	return negative && !isZero ? `-${body}` : body;
}
