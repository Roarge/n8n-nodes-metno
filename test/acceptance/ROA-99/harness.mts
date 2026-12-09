// Test support for the ROA-99 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. The trigger session, the recorded answers and most checks are those
// of the ROA-93 acceptance tests. This file adds the described answers in br and the check of a
// failure by its message alone. Nothing here reaches the network.

import { expect } from 'vitest';
import type { Run, Serve } from '../ROA-93/harness.mts';

export {
	exampleEnFile,
	expectEmitsNothing,
	expectIfModifiedSince,
	expectInputError,
	expectNewItems,
	expectNoFailure,
	expectRequestCount,
	expectRequestFor,
	expectSample,
	firstExampleId,
	inSession,
	noFilterFile,
	noFilterImsFile,
	recorded,
	TriggerSession,
} from '../ROA-93/harness.mts';

/** The message the trigger gives for an answer in br, as the MET Norway Weather node does. */
export const unsupportedBr = 'The answer from MET Norway uses an unsupported Content-Encoding: br';

/** The first line of the body of each described answer in br, by status. */
const statusLines: Record<number, string> = {
	429: '429 Too Many Requests',
	502: '502 Bad Gateway',
	503: '503 Service Unavailable',
	504: '504 Gateway Timeout',
};

/**
 * A described answer in br: the status, and exactly the headers content-type text/plain,
 * content-encoding br and a date equal to the clock at the request. The body is two lines of plain
 * text, not compressed: the status line and The backend did not answer.
 */
export function inBr(status: number): Serve {
	const line = statusLines[status];
	expect(line, `a described answer in br with status ${status}`).toBeDefined();
	const text = `${line as string}\nThe backend did not answer`;
	return () => ({
		statusCode: status,
		headers: { 'content-type': 'text/plain', 'content-encoding': 'br', date: new Date().toUTCString() },
		body: Buffer.from(text, 'utf8'),
		text,
	});
}

/** The run threw an error, of any class, whose message is exactly the one given. */
export function expectFailureMessage(run: Run, message: string): void {
	expect(run.failure, 'the run threw an error').toBeDefined();
	const failure = run.failure as { message?: unknown } | null;
	expect(failure !== null && typeof failure === 'object', 'the error is an object').toBe(true);
	expect((failure as { message?: unknown }).message, 'the message of the error').toBe(message);
}
