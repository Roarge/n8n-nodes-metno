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

	it('keeps in units only the entries of the named fields the item holds', async () => {
		const { pickFields } = await loadSelectFields();
		const item = {
			air_temperature: 3.1,
			next_1_hours_precipitation_amount: 0.2,
			next_1_hours_symbol_code: 'cloudy',
			air_pressure_at_sea_level: 1012,
			units: {
				air_temperature: 'celsius',
				next_1_hours_precipitation_amount: 'mm',
				air_pressure_at_sea_level: 'hPa',
			},
		};
		expect(
			pickFields(item, ['air_temperature', 'next_1_hours_precipitation_amount', 'next_1_hours_symbol_code', 'units']),
		).toStrictEqual({
			air_temperature: 3.1,
			next_1_hours_precipitation_amount: 0.2,
			next_1_hours_symbol_code: 'cloudy',
			units: { air_temperature: 'celsius', next_1_hours_precipitation_amount: 'mm' },
		});
	});

	it('gives units an empty object when no named field has a unit', async () => {
		const { pickFields } = await loadSelectFields();
		const item = { next_1_hours_symbol_code: 'cloudy', units: { air_temperature: 'celsius' } };
		expect(pickFields(item, ['next_1_hours_symbol_code', 'units'])).toStrictEqual({
			next_1_hours_symbol_code: 'cloudy',
			units: {},
		});
	});

	it('gives no units when units is not named', async () => {
		const { pickFields } = await loadSelectFields();
		const item = { air_temperature: 3.1, units: { air_temperature: 'celsius' } };
		expect(pickFields(item, ['air_temperature'])).toStrictEqual({ air_temperature: 3.1 });
	});

	it('gives no units when the item has no units, as Weather Alert items', async () => {
		const { pickFields } = await loadSelectFields();
		expect(pickFields({ event: 'Wind' }, ['event', 'units'])).toStrictEqual({ event: 'Wind' });
	});
});
