// Criterion 2 of ROA-116: a unit test that reads the County description of the MET Norway Weather
// Alert Trigger as the scenario of criterion 1 says. It fails on the code before the change, which
// gives the example as "such as 3 or 46", and passes after it. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import { triggerParameterDescription } from './harness.mts';

const countyDescription =
	'The county code, one or two digits, e.g. 3 or 46. One digit is sent with a leading zero, so 3 goes out as 03. A county code MET does not know gives no alerts rather than a refusal.';

describe('ROA-116 criterion 2', () => {
	it('the County description of the alert trigger gives its example with e.g. and keeps its other two sentences', async () => {
		expect(await triggerParameterDescription('County'), 'the County description of the trigger').toBe(
			countyDescription,
		);
	});
});
