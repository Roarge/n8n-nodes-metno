// Criterion 1 of ROA-20 (R-TX-01): Forecast Type offers five options and the language is never
// folded into them. See README.md in this directory.

import { describe, expect, it } from 'vitest';
import { optionsOf, textForecastParameters } from './parameters.mts';

describe('ROA-20 Text Forecast parameters', () => {
	it('Forecast Type offers exactly the five forecast types with no language in them', async () => {
		const parameters = await textForecastParameters();
		const forecastType = parameters.only('Forecast Type');
		expect(forecastType.type, 'type of Forecast Type').toBe('options');
		const names = optionsOf(forecastType).map((option) => option.name);
		expect([...names].sort()).toEqual(
			['Coast', 'Land Overview', 'Sea', 'Sea in WMO Terms', 'Severe Weather Outlook'].sort(),
		);
	});
});
