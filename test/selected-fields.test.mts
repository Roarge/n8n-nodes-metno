import { describe, expect, it } from 'vitest';

const selectFieldsModule = '../nodes/MetNorwayWeather/selectFields.ts';

async function loadSelectFields() {
	return (await import(selectFieldsModule)) as {
		fieldNames: (text: string) => string[];
		pickFields: (item: Record<string, unknown>, names: readonly string[]) => Record<string, unknown>;
	};
}

describe('fieldNames', () => {
	it('splits on commas, trims and drops empty names', async () => {
		const { fieldNames } = await loadSelectFields();
		expect(fieldNames(' air_temperature, next_1_hours_precipitation_amount ,, ')).toStrictEqual([
			'air_temperature',
			'next_1_hours_precipitation_amount',
		]);
	});

	it('gives no names for an empty text', async () => {
		const { fieldNames } = await loadSelectFields();
		expect(fieldNames('  ')).toStrictEqual([]);
	});
});

describe('pickFields', () => {
	it('keeps only the named fields the item has, and keeps null values', async () => {
		const { pickFields } = await loadSelectFields();
		const item = { event: 'sunrise', time: null, body: 'Sun' };
		expect(pickFields(item, ['event', 'time', 'missing'])).toStrictEqual({ event: 'sunrise', time: null });
	});

	it('gives an empty object when no name is given', async () => {
		const { pickFields } = await loadSelectFields();
		expect(pickFields({ event: 'sunrise' }, [])).toStrictEqual({});
	});
});
