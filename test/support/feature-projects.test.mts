// Self-test of test/support/feature-projects.mts, which vitest.config.mts uses to set up the
// projects that run feature files. It sits in test/support/, which pull requests do not change.
import { describe, expect, it } from 'vitest';

import { arrivalOrder, stepPlaces, unrunFeatureFiles } from './feature-projects.mts';

describe('stepPlaces', () => {
	const stepFiles = [
		'features/steps/contact.steps.mts',
		'test/acceptance/ROA-30/air-quality.steps.mts',
		'test/acceptance/ROA-18/sun-moon.steps.mts',
		'test/acceptance/ROA-100/later.steps.mts',
		'test/acceptance\\ROA-14\\alerts.steps.mts',
		'test/acceptance/ROA-20/text-forecast.steps.mts',
		'test/acceptance/ROA-20/more.steps.mts',
		'test/acceptance/ABC-20/other.steps.mts',
		'test/acceptance/misc/helpers.steps.mts',
		'test/acceptance/loose.steps.mts',
	];
	const places = stepPlaces(stepFiles);

	it('puts features/steps first, then the directories in the order they reached the default branch', () => {
		expect(places.slice(0, arrivalOrder.length + 1)).toEqual([
			'features/steps/',
			...arrivalOrder.map((key) => `test/acceptance/${key}/`),
		]);
		expect(arrivalOrder.slice(0, 6)).toEqual(['ROA-9', 'ROA-17', 'ROA-6', 'ROA-8', 'ROA-10', 'ROA-7']);
		expect(arrivalOrder.indexOf('ROA-18')).toBeLessThan(arrivalOrder.indexOf('ROA-23'));
	});

	it('puts every other issue directory after them, by issue number, whatever its number', () => {
		expect(places.slice(arrivalOrder.length + 1)).toEqual([
			'test/acceptance/ROA-14/',
			'test/acceptance/ABC-20/',
			'test/acceptance/ROA-20/',
			'test/acceptance/ROA-30/',
			'test/acceptance/ROA-100/',
		]);
	});

	it('leaves out a directory that is not named after an issue, and a step file directly in test/acceptance/', () => {
		expect(places.some((place) => place.includes('misc') || place === 'test/acceptance/')).toBe(false);
	});

	it('lists each directory once', () => {
		expect(new Set(places).size).toBe(places.length);
		expect(new Set(arrivalOrder).size).toBe(arrivalOrder.length);
	});
});

describe('unrunFeatureFiles', () => {
	it('finds feature files that a project would not run', () => {
		expect(
			unrunFeatureFiles([
				'test/acceptance/ROA-1/a.feature',
				'test/acceptance/ROA-1/b.feature.md',
				'test/acceptance/ROA-1/c.FEATURE',
				'features/d.Feature.md',
				'features/e.features',
				'features/steps/f.steps.mts',
			]),
		).toEqual(['test/acceptance/ROA-1/b.feature.md', 'test/acceptance/ROA-1/c.FEATURE', 'features/d.Feature.md']);
	});
});
