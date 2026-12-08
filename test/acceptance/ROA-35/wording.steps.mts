// Step definitions for test/acceptance/ROA-35/wording.feature (R-AG-01, R-AG-02, R-AG-03,
// R-UI-02, R-UI-03, R-LG-01, R-LG-03, R-LG-04). See README.md in this directory. Every step of the
// feature is defined here. Phrases are matched without regard to letter case. Nothing here
// reaches the network.

import { readdirSync } from 'node:fs';
import { Given, Then, When, type DataTable } from 'quickpickle';
import { expect } from 'vitest';
import { answerFromText, parseInput, recordedAnswer, type Answer } from '../ROA-32/harness.mts';
import { repoFile } from '../ROA-11/package-loader.mts';
import {
	alarmingWords,
	allParameters,
	choicesOf,
	containsPhrase,
	firstItemJson,
	isObject,
	listedTypes,
	Parameters,
	parametersFor,
	runNode,
	usableContact,
	weatherProperties,
	type FoundParameter,
	type ListedType,
	type RunResult,
	type Setting,
} from './harness.mts';

const weatherNodeName = 'MET Norway Weather';

interface Roa35 {
	listed?: ListedType[];
	/** The texts read by a When step, each with where it was found. */
	texts?: Array<{ where: string; text: unknown }>;
	parameters?: Parameters;
	found?: FoundParameter[];
	resource?: string;
	operation?: string;
	settings?: Setting[];
	items?: Setting[][];
	contact?: string;
	expectNoRequest?: boolean;
	result?: RunResult;
}

interface State {
	roa35?: Roa35;
}

function roa35Of(state: State): Roa35 {
	state.roa35 ??= {};
	return state.roa35;
}

function listedOf(state: State): ListedType[] {
	const listed = roa35Of(state).listed;
	expect(listed, 'the listed nodes and credentials have been loaded').toBeDefined();
	return listed as ListedType[];
}

function weatherNode(listed: ListedType[]): ListedType {
	const found = listed.filter((type) => type.kind === 'node' && type.description.displayName === weatherNodeName);
	expect(found.length, `listed nodes with display name ${weatherNodeName}`).toBe(1);
	return found[0] as ListedType;
}

function isTrigger(type: ListedType): boolean {
	const description = type.description;
	return (
		(Array.isArray(description.group) && description.group.includes('trigger')) ||
		description.polling === true ||
		Array.isArray(description.webhooks) ||
		/Trigger$/.test(String(description.name))
	);
}

function parametersOf(state: State): Parameters {
	const parameters = roa35Of(state).parameters;
	expect(parameters, 'the node parameters have been read').toBeDefined();
	return parameters as Parameters;
}

function textsOf(state: State): Array<{ where: string; text: unknown }> {
	const texts = roa35Of(state).texts;
	expect(texts, 'the texts have been read').toBeDefined();
	return texts as Array<{ where: string; text: unknown }>;
}

function quotedPhrases(text: string): string[] {
	const phrases = [...text.matchAll(/"([^"]+)"/g)].map((match) => match[1] as string);
	expect(phrases.length, `phrases in ${text}`).toBeGreaterThan(0);
	return phrases;
}

function resultOf(state: State): RunResult {
	const result = roa35Of(state).result;
	expect(result, 'the node has run').toBeDefined();
	return result as RunResult;
}

function failureOf(state: State): { message: string; description: unknown; context: unknown } {
	const result = resultOf(state);
	expect(result.failure, 'execute threw').toBeInstanceOf(Error);
	const failure = result.failure as Error & { description?: unknown; context?: unknown };
	return { message: failure.message, description: failure.description, context: failure.context };
}

// Criterion 1

Given(/^the nodes listed in the package$/, async (state: State) => {
	roa35Of(state).listed = (await listedTypes()).filter((type) => type.kind === 'node');
});

When(/^their descriptions are read$/, (state: State) => {
	expect(listedOf(state).length, 'listed nodes').toBeGreaterThan(0);
});

Then(/^the MET Norway Weather node declares usableAsTool true$/, (state: State) => {
	expect(weatherNode(listedOf(state)).description.usableAsTool).toBe(true);
});

Then(/^no trigger node in the package declares usableAsTool$/, (state: State) => {
	for (const type of listedOf(state).filter(isTrigger)) {
		expect(type.description.usableAsTool, `usableAsTool of ${type.file}`).toBeUndefined();
	}
});

// Criteria 2 and 12: the node as a whole

Given(/^the MET Norway Weather node$/, async (state: State) => {
	roa35Of(state).listed = (await listedTypes()).filter((type) => type.kind === 'node');
	weatherNode(listedOf(state));
});

When(/^its node description is read$/, (state: State) => {
	roa35Of(state).texts = [{ where: 'the node description', text: weatherNode(listedOf(state)).description.description }];
});

Then(/^it contains "([^"]+)"$/, (state: State, phrase: string) => {
	const found = roa35Of(state).found;
	if (found !== undefined) {
		// Criterion 3: every parameter read.
		const missing = found
			.filter(({ parameter }) => !containsPhrase(parameter.description, phrase))
			.map(({ where, parameter }) => `${where}: ${String(parameter.description)}`);
		expect(missing, `parameter descriptions without ${phrase}`).toEqual([]);
		return;
	}
	for (const { where, text } of textsOf(state)) {
		expect(containsPhrase(text, phrase), `${where} contains ${phrase}: ${String(text)}`).toBe(true);
	}
});

Then(
	/^it states that the node cannot look up place names, containing the phrase "([^"]+)"$/,
	(state: State, phrase: string) => {
		for (const { where, text } of textsOf(state)) {
			expect(containsPhrase(text, phrase), `${where} contains ${phrase}: ${String(text)}`).toBe(true);
		}
	},
);

Given(/^a MET Norway Weather node with Resource "([^"]+)" and Operation "([^"]+)"$/, async (state: State, resource: string, operation: string) => {
	const roa35 = roa35Of(state);
	roa35.resource = resource;
	roa35.operation = operation;
	roa35.parameters = await parametersFor(resource, operation);
	if (resource === 'Air Quality') {
		roa35.parameters.set('Location Type', 'Coordinates');
	}
});

When(/^the descriptions of its Latitude and Longitude parameters are read$/, (state: State) => {
	const parameters = parametersOf(state);
	roa35Of(state).texts = ['Latitude', 'Longitude'].map((displayName) => {
		const { property } = parameters.find(displayName);
		return { where: `${displayName} of ${String(roa35Of(state).resource)} ${String(roa35Of(state).operation)}`, text: (property as Record<string, unknown>).description };
	});
});

Then(/^each contains "([^"]+)" and the phrase "([^"]+)"$/, (state: State, first: string, second: string) => {
	for (const { where, text } of textsOf(state)) {
		for (const phrase of [first, second]) {
			expect(containsPhrase(text, phrase), `${where} contains ${phrase}: ${String(text)}`).toBe(true);
		}
	}
});

// Criterion 3

Given(
	/^every parameter of the MET Norway Weather node other than Resource and Operation, under every resource and operation, and other than County of Weather Alert Get Many$/,
	async (state: State) => {
		const properties = await weatherProperties();
		const getMany = await parametersFor('Weather Alert', 'Get Many');
		roa35Of(state).found = allParameters(properties, weatherNodeName).filter(({ parameter }) => {
			if (parameter.name === 'resource' || parameter.name === 'operation' || parameter.type === 'notice') {
				return false;
			}
			const isGetManyCounty =
				parameter.name === 'county' && properties.includes(parameter) && getMany.isShown(parameter);
			return !isGetManyCounty;
		});
		expect(roa35Of(state).found?.length, 'parameters read').toBeGreaterThan(0);
	},
);

When(/^its description is read$/, (state: State) => {
	expect(roa35Of(state).found, 'the parameters have been gathered').toBeDefined();
});

Then(/^the description is not empty$/, (state: State) => {
	const empty = (roa35Of(state).found ?? [])
		.filter(({ parameter }) => typeof parameter.description !== 'string' || parameter.description.trim() === '')
		.map(({ where }) => where);
	expect(empty, 'parameters without a description').toEqual([]);
});

Then(/^a reviewer confirms that it says what the value is and its unit or format$/, (state: State) => {
	// Checked by review (R-AG-03). The step only names the parameters the reviewer reads.
	expect(roa35Of(state).found, 'the parameters have been gathered').toBeDefined();
});

// Criterion 4

When(/^the descriptions of the parameters shown for that operation are read$/, (state: State) => {
	roa35Of(state).texts = parametersOf(state)
		.shownWithNested()
		.map((parameter) => ({ where: String(parameter.displayName), text: parameter.description }));
});

Then(/^at least one of them contains each of (.+)$/, (state: State, phrases: string) => {
	const texts = textsOf(state);
	for (const phrase of quotedPhrases(phrases)) {
		const holders = texts.filter(({ text }) => containsPhrase(text, phrase));
		expect(holders.length, `shown parameter descriptions that contain ${phrase}`).toBeGreaterThan(0);
	}
});

// Criteria 5 and 6

Given(/^every node and credential listed in the package$/, async (state: State) => {
	roa35Of(state).listed = await listedTypes();
	expect(listedOf(state).some((type) => type.kind === 'credential'), 'a listed credential').toBe(true);
});

When(/^the parameters are read, including those inside collections and options$/, (state: State) => {
	roa35Of(state).found = listedOf(state).flatMap((type) => allParameters(type.description.properties, type.file));
});

Then(/^every parameter of type boolean has a description starting with "([^"]+)"$/, (state: State, start: string) => {
	const wrong = (roa35Of(state).found ?? [])
		.filter(({ parameter }) => parameter.type === 'boolean')
		.filter(({ parameter }) => !(typeof parameter.description === 'string' && parameter.description.toLowerCase().startsWith(start.toLowerCase())))
		.map(({ where, parameter }) => `${where}: ${String(parameter.description)}`);
	expect(wrong, `boolean parameters whose description does not start with ${start}`).toEqual([]);
});

Then(/^every placeholder starts with "([^"]+)"$/, (state: State, start: string) => {
	const wrong = (roa35Of(state).found ?? [])
		.filter(({ parameter }) => Object.prototype.hasOwnProperty.call(parameter, 'placeholder'))
		.filter(({ parameter }) => !(typeof parameter.placeholder === 'string' && parameter.placeholder.toLowerCase().startsWith(start.toLowerCase())))
		.map(({ where, parameter }) => `${where}: ${String(parameter.placeholder)}`);
	expect(wrong, `placeholders that do not start with ${start}`).toEqual([]);
});

When(/^every description, hint and option description is read$/, (state: State) => {
	const texts: Array<{ where: string; text: unknown }> = [];
	for (const type of listedOf(state)) {
		texts.push({ where: `${type.file} description`, text: type.description.description });
		for (const { where, parameter } of allParameters(type.description.properties, type.file)) {
			texts.push({ where: `${where} description`, text: parameter.description });
			texts.push({ where: `${where} hint`, text: parameter.hint });
			for (const option of choicesOf(parameter)) {
				texts.push({ where: `${where} option ${String(option.name)}`, text: option.description });
			}
			if (parameter.type === 'fixedCollection' && Array.isArray(parameter.options)) {
				for (const group of (parameter.options as unknown[]).filter(isObject)) {
					texts.push({ where: `${where} group ${String(group.displayName)}`, text: group.description });
				}
			}
		}
	}
	roa35Of(state).texts = texts;
});

Then(
	/^none contains the words "error", "problem", "failure" or "mistake", in any letter case and including plurals$/,
	(state: State) => {
		const alarming = textsOf(state)
			.filter(({ text }) => typeof text === 'string' && alarmingWords.test(text))
			.map(({ where, text }) => `${where}: ${String(text)}`);
		expect(alarming, 'texts with an alarming word').toEqual([]);
	},
);

// Criterion 7

Given(/^a MET Norway Weather node set up as (.+)$/, (state: State, setup: string) => {
	const roa35 = roa35Of(state);
	let text = setup;
	const contact = /, with Contact "([^"]+)" in the credential$/.exec(text);
	roa35.contact = usableContact;
	if (contact !== null) {
		roa35.contact = contact[1] as string;
		text = text.slice(0, contact.index);
	}
	const settings = parseInput(text) as Setting[];
	const [first, ...rest] = settings;
	expect(first?.[0], `the setup ${setup} starts with Resource`).toBe('Resource');
	roa35.resource = (first as Setting)[1];
	roa35.operation = 'Get';
	roa35.settings = rest;
});

When(/^the node runs and (.+)$/, async (state: State, event: string) => {
	const roa35 = roa35Of(state);
	let answer: Answer = { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
	const met = /^MET answers (?:with )?(.+)$/.exec(event);
	if (met !== null) {
		answer = answerFromText(met[1] as string);
	} else {
		expect(event, 'the event').toMatch(/^nothing is sent, because the (?:latitude|Contact) is refused$/);
		roa35.expectNoRequest = true;
	}
	expect(roa35.resource, 'the resource has been set').toBeDefined();
	roa35.result = await runNode({
		resource: roa35.resource as string,
		operation: roa35.operation as string,
		items: [roa35.settings ?? []],
		answer: () => answer,
		contact: roa35.contact ?? usableContact,
	});
});

Then(/^the item fails$/, (state: State) => {
	const result = resultOf(state);
	failureOf(state);
	expect(result.items, 'items given').toBeUndefined();
	if (roa35Of(state).expectNoRequest === true) {
		expect(result.requests.length, 'requests sent').toBe(0);
	}
});

Then(
	/^neither the message nor the description contains the words "error", "problem", "failure" or "mistake", in any letter case and including plurals$/,
	(state: State) => {
		const { message, description } = failureOf(state);
		expect(message, 'the message').not.toMatch(alarmingWords);
		if (description !== undefined && description !== null) {
			expect(String(description), 'the description').not.toMatch(alarmingWords);
		}
	},
);

// Criterion 8

Given(
	/^a MET Norway Weather node with Resource "Nowcast" and Operation "Get", without Continue On Fail$/,
	(state: State) => {
		const roa35 = roa35Of(state);
		roa35.resource = 'Nowcast';
		roa35.operation = 'Get';
		roa35.contact = usableContact;
	},
);

When(/^the node runs with three input items:$/, (state: State, table: DataTable) => {
	const rows = table.hashes();
	expect(rows.length, 'input items').toBe(3);
	roa35Of(state).items = rows.map((row) => [
		['Latitude', String(row.latitude)],
		['Longitude', String(row.longitude)],
	]);
});

When(
	/^MET answers the Bergen request with the recorded response ([\w-]+) and the Tokyo request with the recorded response ([\w-]+)$/,
	async (state: State, bergen: string, tokyo: string) => {
		const roa35 = roa35Of(state);
		roa35.result = await runNode({
			resource: roa35.resource as string,
			operation: roa35.operation as string,
			items: roa35.items ?? [],
			contact: roa35.contact ?? usableContact,
			answer: (request) => {
				const text = JSON.stringify(request);
				if (text.includes('35.6762')) {
					return recordedAnswer(tokyo);
				}
				expect(text, 'a request for Bergen or Tokyo').toContain('60.3913');
				return recordedAnswer(bergen);
			},
		});
	},
);

Then(/^the execution fails with an error whose item index is (\d+)$/, (state: State, index: string) => {
	const { context } = failureOf(state);
	expect(isObject(context) ? context.itemIndex : undefined, 'the item index of the error').toBe(Number(index));
});

Then(/^the error's message is exactly "([^"]+)"$/, (state: State, message: string) => {
	expect(failureOf(state).message).toBe(message);
});

// Criterion 9: checked by review

Given(
	/^the nodes and the credential listed in the package, the messages the node raises and the documentation in the repository$/,
	async (state: State) => {
		roa35Of(state).listed = await listedTypes();
		const docs = readdirSync(repoFile('docs')).filter((file) => file.endsWith('.md'));
		expect(docs.length, 'documentation pages under docs/').toBeGreaterThan(0);
	},
);

When(
	/^a reviewer reads every display name, description, option name, message and documentation page$/,
	(state: State) => {
		// Checked by review (R-LG-01). The step only gathers the texts the reviewer reads.
		roa35Of(state).texts = listedOf(state).flatMap((type) =>
			allParameters(type.description.properties, type.file).map(({ where, parameter }) => ({
				where,
				text: parameter.displayName,
			})),
		);
	},
);

Then(/^all are in English$/, (state: State) => {
	// Checked by review (R-LG-01).
	expect(textsOf(state).length, 'texts gathered for the reviewer').toBeGreaterThan(0);
});

Then(
	/^Norwegian appears only in values that come from MET or quote MET, such as harbour names and the Frøya example$/,
	(state: State) => {
		// Checked by review (R-LG-01, R-LG-04).
		expect(textsOf(state).length, 'texts gathered for the reviewer').toBeGreaterThan(0);
	},
);

// Criterion 10

When(/^its parameters are read$/, (state: State) => {
	parametersOf(state);
});

function optionNamed(parameter: Record<string, unknown>, name: string): Record<string, unknown> {
	const found = choicesOf(parameter).filter((option) => option.name === name);
	expect(found.length, `options named ${name} of ${String(parameter.displayName)}`).toBe(1);
	return found[0] as Record<string, unknown>;
}

async function textForecastWith(forecastType: string): Promise<Parameters> {
	const parameters = await parametersFor('Text Forecast', 'Get');
	parameters.set('Forecast Type', forecastType);
	return parameters;
}

Then(
	/^Language is a parameter of its own, separate from Forecast Type, shown only when Forecast Type is "([^"]+)" or "([^"]+)"$/,
	async (state: State, first: string, second: string) => {
		const forecastType = parametersOf(state).find('Forecast Type').property as Record<string, unknown>;
		const names = choicesOf(forecastType).map((option) => String(option.name));
		expect(names, 'Forecast Type options').toEqual(expect.arrayContaining([first, second]));
		for (const name of names) {
			const parameters = await textForecastWith(name);
			const languages = parameters.shown().filter((property) => property.displayName === 'Language');
			if (name === first || name === second) {
				expect(languages.length, `top-level Language parameters shown for Forecast Type ${name}`).toBe(1);
				const language = languages[0] as Record<string, unknown>;
				expect(language.name, 'Language is not Forecast Type').not.toBe(forecastType.name);
				expect(language.type, 'type of Language').toBe('options');
			} else {
				const nested = parameters.shownWithNested().filter((parameter) => parameter.displayName === 'Language');
				expect(nested.length, `Language parameters shown for Forecast Type ${name}`).toBe(0);
			}
		}
	},
);

Then(/^Language defaults to English$/, async () => {
	for (const name of ['Coast', 'Sea']) {
		const language = (await textForecastWith(name)).find('Language').property as Record<string, unknown>;
		expect(language.default, `default of Language for Forecast Type ${name}`).toBe(optionNamed(language, 'English').value);
	}
});

Then(
	/^the description of the Forecast Type option "([^"]+)" contains "([^"]+)" and states that .+$/,
	(state: State, option: string, phrase: string) => {
		const forecastType = parametersOf(state).find('Forecast Type').property as Record<string, unknown>;
		const description = optionNamed(forecastType, option).description;
		expect(containsPhrase(description, phrase), `${option} option description contains ${phrase}: ${String(description)}`).toBe(true);
	},
);

Then(
	/^the description of Forecast Type, or of its options "([^"]+)" and "([^"]+)", contains "([^"]+)" and states that Coast and Sea text is in Norwegian when the Norwegian Language is chosen$/,
	(state: State, first: string, second: string, phrase: string) => {
		const forecastType = parametersOf(state).find('Forecast Type').property as Record<string, unknown>;
		const inParameter = containsPhrase(forecastType.description, phrase);
		const inOptions = [first, second].every((name) => containsPhrase(optionNamed(forecastType, name).description, phrase));
		expect(inParameter || inOptions, `Forecast Type, or both its ${first} and ${second} options, mention ${phrase}`).toBe(true);
	},
);

// Criterion 11

Given(
	/^a MET Norway Weather node with Resource "([^"]+)", Operation "([^"]+)", (.+)$/,
	(state: State, resource: string, operation: string, rest: string) => {
		const roa35 = roa35Of(state);
		const settings = parseInput(rest) as Setting[];
		const output = settings.filter(([name]) => name === 'Output');
		expect(output, 'the Output of the scenario').toEqual([['Output', 'Simplified']]);
		roa35.resource = resource;
		roa35.operation = operation;
		roa35.settings = settings.filter(([name]) => name !== 'Output');
		roa35.contact = usableContact;
	},
);

Then(/^the first item has (.+)$/, (state: State, fields: string) => {
	const json = firstItemJson(resultOf(state));
	const pairs = [...fields.matchAll(/(\w+) "([^"]*)"/g)];
	expect(pairs.length, `fields in ${fields}`).toBeGreaterThan(0);
	for (const [, key, value] of pairs) {
		expect(json[key as string], `${String(key)} of the first item`).toBe(value);
	}
});

// Criterion 12

When(/^its descriptions are read$/, async (state: State) => {
	roa35Of(state).parameters = await parametersFor('Weather Alert', 'Get Many');
});

Then(/^the description of the Weather Alert Language option for Norwegian contains "([^"]+)"$/, (state: State, phrase: string) => {
	const language = parametersOf(state).find('Language').property as Record<string, unknown>;
	const description = optionNamed(language, 'Norwegian').description;
	expect(containsPhrase(description, phrase), `the Norwegian option description contains ${phrase}: ${String(description)}`).toBe(true);
});

Then(
	/^the description of the Air Quality operation contains "([^"]+)" and refers to location names and paths$/,
	async (_state: State, phrase: string) => {
		const parameters = new Parameters(await weatherProperties());
		parameters.set('Resource', 'Air Quality');
		const operation = parameters.find('Operation').property as Record<string, unknown>;
		const description = optionNamed(operation, 'Get').description;
		for (const wanted of [phrase, 'name', 'path']) {
			expect(containsPhrase(description, wanted), `the Air Quality Get description contains ${wanted}: ${String(description)}`).toBe(true);
		}
	},
);
