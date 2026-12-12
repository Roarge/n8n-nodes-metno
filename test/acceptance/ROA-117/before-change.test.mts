// Criterion 6 of ROA-117: one unit test for each scenario of criteria 1, 2, 3 and 5, making the
// same checks with checks.mts. Those of criteria 1, 2 and 3 fail on the code before the change. See
// README.md in this directory.

import { afterAll, describe, it } from 'vitest';
import {
	builtPackage,
	expectCodexFiles,
	expectDifferentFiles,
	expectNoWarningOf,
	expectNoWord,
	expectSquareSvg,
	iconFiles,
	longRunMs,
	namesToCheck,
	removeBuilds,
	runLint,
} from './checks.mts';

afterAll(() => {
	removeBuilds();
});

describe('ROA-117 criterion 6', () => {
	it('every listed node has a codex file beside its built node file with the categories Miscellaneous and Utility', { timeout: longRunMs }, async () => {
		expectCodexFiles(await builtPackage(), ['Miscellaneous', 'Utility']);
	});

	it('every listed node and credential has different light and dark square SVG icon files in the built package', { timeout: longRunMs }, async () => {
		for (const files of iconFiles(await builtPackage())) {
			expectDifferentFiles(files);
			expectSquareSvg(files.light);
			expectSquareSvg(files.dark);
		}
	});

	it('npm run lint reports no warning of the rule icon-prefer-themed-variants', { timeout: longRunMs }, async () => {
		expectNoWarningOf(await runLint(), '@n8n/community-nodes/icon-prefer-themed-variants');
	});

	it('no package, node or credential name or display name contains the word Yr', { timeout: longRunMs }, async () => {
		expectNoWord(namesToCheck(await builtPackage()), 'Yr');
	});
});
