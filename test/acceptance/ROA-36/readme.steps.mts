// Step definitions for test/acceptance/ROA-36/readme.feature (R-DOC-01 to R-DOC-07). See README.md
// in this directory. Every step of the feature is defined here. The criteria are checked by
// review; these steps only check that the README holds the names, numbers and texts the issue
// gives. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';

/** A text the README must contain, as written, or a pattern it must match. */
type Phrase = string | RegExp;

interface Roa36 {
	/** README.md at the top of the repository, as written. */
	raw: string;
	/** The same with blockquote marks removed and every run of white space made one space. */
	text: string;
}

interface State {
	roa36?: Roa36;
}

const readmePath = fileURLToPath(new URL('../../../README.md', import.meta.url));

function normalise(markdown: string): string {
	return markdown.replace(/^[ \t]*(?:>[ \t]?)+/gm, '').replace(/\s+/g, ' ');
}

function readmeOf(state: State): Roa36 {
	const readme = state.roa36;
	expect(readme, 'the README has been read').toBeDefined();
	return readme as Roa36;
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/** A step pattern that matches exactly the given step text. */
function step(text: string): RegExp {
	return new RegExp(`^${escapeRegExp(text)}$`);
}

/** Fails, naming every phrase the README lacks. */
function expectPhrases(state: State, phrases: Phrase[]): void {
	const { text } = readmeOf(state);
	const missing = phrases
		.filter((phrase) => (typeof phrase === 'string' ? !text.includes(phrase) : !phrase.test(text)))
		.map(String);
	expect(missing, 'phrases the README lacks').toEqual([]);
}

/** The URLs of the README's links: Markdown links, angle-bracket links, HTML links and bare URLs. */
function linksOf(state: State): string[] {
	const { raw } = readmeOf(state);
	const links: string[] = [];
	for (const match of raw.matchAll(/\]\(\s*<?(https?:\/\/[^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/g)) links.push(match[1]);
	for (const match of raw.matchAll(/^\s*\[[^\]]+\]:\s*<?(https?:\/\/[^\s>]+)>?/gm)) links.push(match[1]);
	for (const match of raw.matchAll(/<(https?:\/\/[^\s>]+)>/g)) links.push(match[1]);
	for (const match of raw.matchAll(/href\s*=\s*["'](https?:\/\/[^"']+)["']/g)) links.push(match[1]);
	for (const match of raw.matchAll(/https?:\/\/[^\s<>()[\]"'`]*[^\s<>()[\]"'`.,;:!?*_]/g)) links.push(match[0]);
	return links;
}

function minutes(count: number): RegExp {
	return new RegExp(`\\b${count}[ -]minutes?\\b`, 'i');
}

const threeHours = /\b3[ -]hours?\b/i;

Given(/^the README$/, (state: State) => {
	const raw = readFileSync(readmePath, 'utf8');
	state.roa36 = { raw, text: normalise(raw) };
});

// The README is read as a whole: which part of it holds a text is checked by review.
When(/^a reviewer reads (?:the part on the credential|the part on stored responses|it|the advice on schedules|the usage part)$/, (state: State) => {
	readmeOf(state);
});

// Criterion 1

Then(step('it explains that MET Norway needs a way to reach the operator and may block a client it cannot contact'), (state: State) => {
	expectPhrases(state, ['Contact', /\bblock/i]);
});

Then(
	step('it says MET accepts an email address, or a web address with contact details such as a website or a repository link'),
	(state: State) => {
		expectPhrases(state, [/\be-?mail address/i, /\bweb address/i, /\brepositor(?:y|ies)\b/i]);
	},
);

Then(step('it says a non-personal address is preferred'), (state: State) => {
	expectPhrases(state, [/\bnon-personal\b/i]);
});

Then(
	step(
		"it lists what the node refuses: values over 200 characters or with control characters, MET's own example contacts, any value containing MyTestApp or mozilla, the generic client names okhttp, dalvik, fhttp and java, and reserved hosts such as example.com, localhost and names ending in .example, .test, .invalid or .localhost",
	),
	(state: State) => {
		expectPhrases(state, [
			/\b200 characters\b/i,
			/\bcontrol characters\b/i,
			'MyTestApp',
			/\bmozilla\b/i,
			/\bokhttp\b/i,
			/\bdalvik\b/i,
			/\bfhttp\b/i,
			/\bjava\b/i,
			'example.com',
			/(?<![.\w])localhost\b/,
			/\.example\b/,
			/\.test\b/,
			/\.invalid\b/,
			/\.localhost\b/,
		]);
	},
);

Then(step('it says MET logs the IP address of the n8n server and the coordinates requested'), (state: State) => {
	expectPhrases(state, [/\blog(?:s|ged|ging)?\b/i, 'IP address', /\bcoordinates\b/i]);
});

// Criterion 2

Then(/^it contains a link to "([^"]+)"$/, (state: State, url: string) => {
	expect(linksOf(state), `links of the README`).toContain(url);
});

Then(/^it contains, character for character, the quotation "([^"]+)"$/, (state: State, quotation: string) => {
	expectPhrases(state, [quotation]);
});

// Criterion 3

Then(
	step(
		'it explains that each node keeps the last responses in its workflow static data and returns a stored response instead of asking MET too early',
	),
	(state: State) => {
		expectPhrases(state, [/\bstatic data\b/i]);
	},
);

Then(step('it explains the marker source.fromStore on items that come from the store'), (state: State) => {
	expectPhrases(state, ['source.fromStore']);
});

Then(
	step(
		"it gives the minimum intervals: never before MET's Expires, at least 5 minutes for any request, 30 minutes for Forecast in the Nordic area and 3 hours elsewhere, and 10 minutes for Weather Alert Get Many and Get Examples",
	),
	(state: State) => {
		expectPhrases(state, ['Expires', minutes(5), minutes(30), threeHours, minutes(10), 'Nordic', 'Get Many', 'Get Examples']);
	},
);

Then(step('it says that a stored CAP alert file is reused without asking MET again'), (state: State) => {
	expectPhrases(state, [/\bCAP\b/]);
});

Then(
	step(
		'it gives the pauses: 10 minutes for every request of the node after a 429, at least 60 seconds for the same request after a 502, 503 or 504, and none after a 403',
	),
	(state: State) => {
		expectPhrases(state, [minutes(10), /\b429\b/, /\b60[ -]seconds?\b/i, /\b502\b/, /\b503\b/, /\b504\b/, /\b403\b/]);
	},
);

Then(
	step(
		'it gives the size limits: no body over 512 kB is stored, at most 20 bodies and 1 MB per node, and timing kept for up to 200 requests',
	),
	(state: State) => {
		expectPhrases(state, [
			/\b512 ?kB\b/i,
			/\b20 (?:[\w-]+ ){0,2}(?:bodies|responses)\b/i,
			/\b1 ?MB\b/,
			/\b200 (?:[\w-]+ ){0,2}(?:requests|URLs|addresses)\b/i,
		]);
	},
);

Then(
	/^it gives the messages a user sees when a request is held back, "([^"]+)" and "([^"]+)"$/,
	(state: State, first: string, second: string) => {
		// The README may show the time as <time> or as an example time.
		expectPhrases(state, [first.replace(/ <time>$/, ''), second.replace(/ <time>$/, '')]);
	},
);

Then(step('it says two nodes asking for the same data each send their own request'), (state: State) => {
	expectPhrases(state, [/\btwo (?:[\w-]+ ){0,3}nodes\b/i]);
});

Then(
	step('it says that it is not yet confirmed whether manual runs save static data, so a manual run may start with an empty store'),
	(state: State) => {
		expectPhrases(state, [/\bmanual (?:runs?|executions?)\b/i, /\bconfirmed\b/i, /\bstatic data\b/i]);
	},
);

Then(
	step(
		'it says the Nordic area is approximated by two boxes, which give the 3-hour interval to the southernmost part of Denmark, the Faroe Islands, Iceland and Svalbard and the 30-minute interval to part of Russian Karelia',
	),
	(state: State) => {
		expectPhrases(state, ['Nordic', threeHours, minutes(30), 'Denmark', 'Faroe Islands', 'Iceland', 'Svalbard', 'Karelia']);
	},
);

Then(
	step('it says MET does not state how its limit of 20 requests a second applies to a package shared by many installations'),
	(state: State) => {
		expectPhrases(state, [/\b20 requests (?:a|per) second\b/i, /\binstallations?\b/i]);
	},
);

// Criterion 4

Then(/^it contains "([^"]+)"$/, (state: State, phrase: string) => {
	expectPhrases(state, [phrase]);
});

Then(step('it links to the NLOD 2.0 licence and the CC BY 4.0 licence'), (state: State) => {
	const links = linksOf(state);
	expect(
		links.some((url) => /nlod/i.test(url) && /2\.0/.test(url)),
		'a link whose URL contains nlod and 2.0',
	).toBe(true);
	expect(
		links.some((url) => /creativecommons\.org\/licenses\/by\/4\.0/i.test(url)),
		'a link to creativecommons.org/licenses/by/4.0',
	).toBe(true);
});

Then(step('a reviewer finds that it explains the source.attribution and source.licenceUrl fields of every item'), (state: State) => {
	expectPhrases(state, ['source.attribution', 'source.licenceUrl']);
});

Then(
	step(
		'a reviewer finds that it explains that timeUtc (Sun and Moon) and snapped (Ocean Forecast) are derived fields computed by the package, listed in source.derived, and not the responsibility of MET Norway',
	),
	(state: State) => {
		expectPhrases(state, [
			'timeUtc',
			'Sun and Moon',
			'snapped',
			'Ocean Forecast',
			/\bderived\b/i,
			'source.derived',
			/\bnot the responsibility of MET Norway\b/i,
		]);
	},
);

// Criterion 5

/** The README's sentences, with commas and emphasis marks left out. */
function sentencesOf(state: State): string[] {
	return readmeOf(state)
		.text.replace(/[,*_]/g, '')
		.split(/(?<=[.!?])\s+/);
}

Then(step('it states that the package is not made by or endorsed by MET Norway, Yr or NRK'), (state: State) => {
	const statement = /\bnot made by or endorsed by MET Norway Yr or NRK\b/i;
	expect(
		sentencesOf(state).some((sentence) => statement.test(sentence)),
		'a sentence saying the package is not made by or endorsed by MET Norway, Yr or NRK',
	).toBe(true);
});

Then(step('nothing else in it suggests otherwise'), (state: State) => {
	const claim = /\b(?:made|endorsed|built|maintained|published|supported|approved|certified) by (?:the )?(?:MET Norway|Yr|NRK|Norwegian Meteorological Institute)\b/i;
	const official = /\bofficial (?:MET Norway |Yr |NRK )?(?:node|package|integration)\b/i;
	const offending = sentencesOf(state).filter(
		(sentence) => (claim.test(sentence) && !/\bnot\b/i.test(sentence)) || official.test(sentence),
	);
	expect(offending, 'sentences that suggest the package comes from MET Norway, Yr or NRK').toEqual([]);
});

// Criterion 6

Then(
	step('it advises against schedules that run on the hour and recommends adding a few random minutes'),
	(state: State) => {
		expectPhrases(state, [/\bon the hour\b/i, /\brandom/i]);
	},
);

Then(step("it warns against n8n's Retry On Fail with short waits"), (state: State) => {
	expectPhrases(state, ['Retry On Fail']);
});

Then(
	step('it explains that the alert trigger sends at most one request every 10 minutes, whatever poll interval is set'),
	(state: State) => {
		expectPhrases(state, ['MET Norway Weather Alert Trigger', minutes(10), /\bpoll/i]);
	},
);

Then(
	step(
		'it asks users to filter alert requests, by county, point or geographic domain for example, because MET calls the alert feed costly to produce',
	),
	(state: State) => {
		expectPhrases(state, [/\bfilter/i, /\bcostly\b/i]);
	},
);

// Criterion 7

Then(
	step('it holds an example for a forecast, an example for the weather alert trigger and an example for sun events'),
	(state: State) => {
		expectPhrases(state, ['Forecast', 'MET Norway Weather Alert Trigger', 'Sun and Moon', 'Get Sun Events']);
	},
);

Then(step('each example names the parameters to set, using the names the node shows'), (state: State) => {
	expectPhrases(state, ['Latitude', 'Longitude']);
});

Then(
	/^it mentions n8n's "([^"]+)" setting for operations that may return no items, such as alerts when none are active$/,
	(state: State, setting: string) => {
		expectPhrases(state, [setting]);
	},
);
