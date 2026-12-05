// Test support only. Calls Given, When or Then from this directory, so that
// test/support/step-wrapper.test.mts can define a step in a directory of its own choosing.
import type { Given } from 'quickpickle';

export function defineHere(define: typeof Given, ...definition: Parameters<typeof Given>): void {
	define(...definition);
}
