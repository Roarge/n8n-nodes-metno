// Criterion 5 of ROA-91: one unit test for each scenario of criteria 1 to 4, checking the same
// phrases with the checks of checks.mts. Each fails on the README before the change. See README.md
// in this directory.

import { describe, it } from 'vitest';
import {
	expectAnyLetterCase,
	expectAuthorityOutsideQuotation,
	expectCredentialUnitHolding,
	expectEvery200MsBlockNamesExecutions,
	expectEveryRefusalNamed,
	expectHostDot,
	expectMessageAndDescription,
	expectMessageInLetterCase,
	expectNoOneExecutionSpacing,
	expectNoReadAndAccept,
	expectOneForm,
	expectOneRunLoopBlock,
	expectOneRunSpacing,
	expectRefusedFormsListed,
	expectRunsInOneExecution,
	expectSameTimeExecutions,
	expectSharedPackageLimit,
	expectTermsLink,
	expectTermsQuotation,
	readmeBlocks,
	refusalPhrases,
} from './checks.mts';

describe('ROA-91 criterion 5', () => {
	it('the README part on the credential names every refused Contact and the message of the error', () => {
		const blocks = readmeBlocks();
		expectMessageInLetterCase(blocks);
		expectMessageAndDescription(blocks);
		expectEveryRefusalNamed(blocks);
		for (const phrases of refusalPhrases) {
			expectCredentialUnitHolding(blocks, phrases);
		}
		expectAnyLetterCase(blocks);
		expectRefusedFormsListed(blocks);
		expectHostDot(blocks);
	});

	it('the README list of refused contacts keeps to one form', () => {
		expectOneForm(readmeBlocks());
	});

	it('the README part on the terms says that a human in authority accepts them', () => {
		const blocks = readmeBlocks();
		expectNoReadAndAccept(blocks);
		expectAuthorityOutsideQuotation(blocks);
		expectTermsLink(blocks);
		expectTermsQuotation(blocks);
	});

	it('the README gives the spacing of 200 ms for one run of a node', () => {
		const blocks = readmeBlocks();
		expectNoOneExecutionSpacing(blocks);
		expectOneRunSpacing(blocks);
		expectRunsInOneExecution(blocks);
		expectOneRunLoopBlock(blocks);
		expectSameTimeExecutions(blocks);
		expectEvery200MsBlockNamesExecutions(blocks);
		expectSharedPackageLimit(blocks);
	});
});
