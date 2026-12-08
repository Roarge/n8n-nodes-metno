// Criterion 5 of ROA-90: one unit test for each scenario of criteria 1 to 4, checking the same
// phrases with the checks of checks.mts. Each fails on the README before the change. See README.md
// in this directory.

import { describe, it } from 'vitest';
import {
	expect200MsInPart,
	expectEvery200MsBlockNamesExecutions,
	expectHostDot,
	expectHttpRequestNamed,
	expectLoggingNamed,
	expectLoggingSentence,
	expectNoAcceptWhenYouUse,
	expectNoLogsReachSentence,
	expectNoSemicolon,
	expectNoUseTheNodeOtherMeans,
	expectOneExecutionSpacing,
	expectOtherMeansStoreSentence,
	expectRefusedFormsListed,
	expectSameTimeExecutions,
	expectSharedPackageLimit,
	expectTermsLink,
	expectTermsQuotation,
	expectUserAgentNamed,
	readmeBlocks,
} from './checks.mts';

describe('ROA-90 criterion 5', () => {
	it('the README part on the terms says what holds for requests sent by other means', () => {
		const blocks = readmeBlocks();
		expectTermsQuotation(blocks);
		expectNoAcceptWhenYouUse(blocks);
		expectHttpRequestNamed(blocks);
		expectOtherMeansStoreSentence(blocks);
		expectNoUseTheNodeOtherMeans(blocks);
		expectTermsLink(blocks);
	});

	it('the README part on the credential states the logging apart from how MET reaches the operator', () => {
		const blocks = readmeBlocks();
		expectLoggingNamed(blocks);
		expectUserAgentNamed(blocks);
		expectLoggingSentence(blocks);
		expectNoLogsReachSentence(blocks);
	});

	it('the README gives the spacing of 200 ms for one execution and not for executions at the same time', () => {
		const blocks = readmeBlocks();
		expectOneExecutionSpacing(blocks);
		expectSameTimeExecutions(blocks);
		expect200MsInPart(blocks);
		expectEvery200MsBlockNamesExecutions(blocks);
		expectSharedPackageLimit(blocks);
	});

	it('the README holds no semicolon and still lists every refused form of Contact', () => {
		const blocks = readmeBlocks();
		expectNoSemicolon();
		expectRefusedFormsListed(blocks);
		expectHostDot(blocks);
	});
});
