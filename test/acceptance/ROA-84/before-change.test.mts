// Criterion 9 of ROA-84: one unit test for each scenario of criteria 1 to 8, and for each row of
// their outlines, checking the same phrases with the checks of checks.mts. Each fails on the code
// and README before the change. See README.md in this directory.

import { describe, it } from 'vitest';
import {
	descriptionOf,
	expectContains,
	expectEmptySimplifiedAndSelected,
	expectEveryNoItemsSentenceNamesBoth,
	expectForecastNowcastWind,
	expectFourItemsOnlyWithSimplified,
	expectHostDot,
	expectMessageWithTime,
	expectNo429TooEarly,
	expectNoSubseasonalWindSentence,
	expectNotContains,
	expectOneItemPerNewAlert,
	expectRawOneItem,
	expectRiskMatrixColourOptions,
	expectTimeInUtc,
	credentialHeading,
	emptyResultsHeading,
	joined,
	oldTriggerPhrase,
	outputPhrases,
	pausedMessage,
	readmeBlocks,
	sectionBlocks,
	sunEventsHeading,
	tooEarlyMessage,
	triggerHeading,
	triggerParameter,
	weatherOutputParameter,
	weatherParameter,
} from './checks.mts';

function expectRiskMatrixColour(parameter: Record<string, unknown>): void {
	const description = descriptionOf(parameter);
	expectNotContains(description, ['Leave empty']);
	expectContains(description, ['Any']);
	expectRiskMatrixColourOptions(parameter);
}

async function expectOffset(operation: string): Promise<void> {
	const description = descriptionOf(await weatherParameter('Sun and Moon', operation, 'Offset'));
	expectContains(description, ['+HH:MM', '-HH:MM'], true);
	expectNotContains(description, ['hh:mm'], true);
	expectContains(description, ['e.g.'], true);
}

describe('ROA-84 criterion 9', () => {
	it('the Output description names no wind direction for Subseasonal Forecast and keeps its phrases', async () => {
		const output = descriptionOf(await weatherOutputParameter());
		expectNoSubseasonalWindSentence(output);
		expectForecastNowcastWind(output);
		expectContains(output, outputPhrases);
	});

	it('Risk Matrix Colour of Weather Alert Get Many says to choose Any and gives an example', async () => {
		const parameter = await weatherParameter('Weather Alert', 'Get Many', 'Risk Matrix Colour');
		expectRiskMatrixColour(parameter);
		expectContains(descriptionOf(parameter), ['e.g.']);
	});

	it('Risk Matrix Colour of the alert trigger says to choose Any', async () => {
		expectRiskMatrixColour(await triggerParameter('Risk Matrix Colour'));
	});

	it('Offset of Get Sun Events gives the form as +HH:MM or -HH:MM', async () => {
		await expectOffset('Get Sun Events');
	});

	it('Offset of Get Moon Events gives the form as +HH:MM or -HH:MM', async () => {
		await expectOffset('Get Moon Events');
	});

	it('the README gives each message for a request held back with its cause and the form of its time', () => {
		const blocks = readmeBlocks();
		expectMessageWithTime(blocks, pausedMessage);
		expectMessageWithTime(blocks, tooEarlyMessage);
		expectNo429TooEarly(blocks);
		expectTimeInUtc(blocks);
	});

	it('the README gives no items for empty answers in Simplified and Selected Fields and one item in Raw', () => {
		const blocks = readmeBlocks();
		expectEmptySimplifiedAndSelected(blocks);
		expectEveryNoItemsSentenceNamesBoth(blocks);
		expectRawOneItem(sectionBlocks(blocks, emptyResultsHeading), 'the part on empty results');
	});

	it('the README sun events example gives four items in Simplified and one in Raw', () => {
		const blocks = readmeBlocks();
		expectFourItemsOnlyWithSimplified(blocks);
		expectRawOneItem(sectionBlocks(blocks, sunEventsHeading), 'the example for sun events');
	});

	it('the README part on the credential says the host must contain a dot', () => {
		const blocks = readmeBlocks();
		expectContains(joined(sectionBlocks(blocks, credentialHeading)), ['host', 'dot']);
		expectHostDot(blocks);
	});

	it('the README trigger example gives one item for each new alert of a poll', () => {
		const blocks = readmeBlocks();
		const example = joined(sectionBlocks(blocks, triggerHeading));
		expectContains(example, ['poll', 'workflow']);
		expectOneItemPerNewAlert(blocks);
		expectNotContains(example, [oldTriggerPhrase]);
	});
});
