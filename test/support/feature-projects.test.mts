// Self-test of test/support/feature-projects.mts, which vitest.config.mts uses to set up the
// projects that run feature files. It sits in test/support/, which pull requests do not change.
import { describe, expect, it } from 'vitest';

import { projectStepFiles, sharedStepDirectories, unrunFeatureFiles } from './feature-projects.mts';

describe('projectStepFiles', () => {
	const stepFiles = [
		'features/steps/contact.steps.mts',
		'test/acceptance/ROA-18/sun-moon.steps.mts',
		'test/acceptance\\ROA-23\\ocean.steps.mts',
		'test/acceptance/ROA-1/one.steps.mts',
		'test/acceptance/ROA-14/alerts.steps.mts',
		'test/acceptance/ROA-20/text-forecast.steps.mts',
		'test/acceptance/ROA-20/more.steps.mts',
		'test/acceptance/ROA-30/air-quality.steps.mts',
		'test/acceptance/loose.steps.mts',
	];
	const shared = [
		'features/steps/contact.steps.mts',
		'test/acceptance/ROA-18/sun-moon.steps.mts',
		'test/acceptance\\ROA-23\\ocean.steps.mts',
	];

	it('gives the project of a directory outside the set the shared step files and its own, and no others', () => {
		expect(projectStepFiles(stepFiles, 'test/acceptance/ROA-20/')).toEqual([
			...shared,
			'test/acceptance/ROA-20/text-forecast.steps.mts',
			'test/acceptance/ROA-20/more.steps.mts',
		]);
		expect(projectStepFiles(stepFiles, 'test/acceptance/ROA-1/')).toEqual([
			...shared,
			'test/acceptance/ROA-1/one.steps.mts',
		]);
	});

	it('gives the project of a directory in the set, and the project of features/, the shared step files', () => {
		expect(projectStepFiles(stepFiles, 'test/acceptance/ROA-23/')).toEqual(shared);
		expect(projectStepFiles(stepFiles, '')).toEqual(shared);
	});

	it('holds the directories that were on the default branch when the rule came in, each once', () => {
		expect([...sharedStepDirectories].sort()).toEqual(
			[
				'ROA-6',
				'ROA-7',
				'ROA-8',
				'ROA-9',
				'ROA-10',
				'ROA-11',
				'ROA-12',
				'ROA-13',
				'ROA-17',
				'ROA-18',
				'ROA-19',
				'ROA-21',
				'ROA-22',
				'ROA-23',
				'ROA-24',
				'ROA-29',
				'ROA-31',
				'ROA-67',
			].sort(),
		);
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
