// Step definitions for test/acceptance/ROA-6/user-agent.feature (R-ID-03).
//
// The code under test is buildUserAgent in credentials/userAgent.ts. It is imported when a
// scenario runs, not when this file loads, because every step file is loaded for every feature
// file.
//
// The step text the Contact is "<text>" is also used by features/contact.feature. It is defined
// here with priority 1, so this definition is the one that runs wherever the text appears. It
// keeps the Contact, exactly as written, in the world property contact. See README.md.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';

const product = 'n8n-nodes-metno';

interface UserAgentState {
	contact?: string;
	roa6Version?: string;
	roa6Built?: boolean;
	roa6Value?: unknown;
}

// The version field of the repository's package.json, read from the file itself.
function packageVersion(): string {
	const file = fileURLToPath(new URL('../../../package.json', import.meta.url));
	const manifest = JSON.parse(readFileSync(file, 'utf8')) as { version?: unknown };
	expect(typeof manifest.version, 'package.json has no version text').toBe('string');
	return manifest.version as string;
}

function builtValue(state: UserAgentState): string {
	expect(state.roa6Built, 'the User-Agent was not built').toBe(true);
	expect(typeof state.roa6Value, 'the User-Agent is not a text').toBe('string');
	return state.roa6Value as string;
}

Given(
	/^the Contact is "([^"]*)"$/,
	(state: UserAgentState, contact: string) => {
		state.contact = contact;
	},
	1,
);

Given(
	/^the Contact is a line feed, two spaces, "([^"]*)", a tab and a space$/,
	(state: UserAgentState, contact: string) => {
		state.contact = '\n' + '  ' + contact + '\t' + ' ';
	},
);

Given(
	/^the Contact is made of the local part "([^"]*)" and the host "([^"]*)"$/,
	(state: UserAgentState, localPart: string, host: string) => {
		state.contact = `${localPart}@${host}`;
	},
);

Given('the version in package.json is read by the test', (state: UserAgentState) => {
	state.roa6Version = packageVersion();
});

When('the node builds the User-Agent', async (state: UserAgentState) => {
	const { buildUserAgent } = await import('../../../credentials/userAgent.ts');
	if (state.contact === undefined) {
		throw new Error('The scenario gave no Contact');
	}
	state.roa6Built = true;
	state.roa6Value = buildUserAgent(state.contact);
});

Then(
	/^the value is "n8n-nodes-metno\/" followed by (that|the) version, one space and "([^"]*)"$/,
	(state: UserAgentState, which: string, contact: string) => {
		let version: string;
		if (which === 'that') {
			expect(state.roa6Version, 'the test has not read the version').toBeDefined();
			version = state.roa6Version as string;
		} else {
			version = packageVersion();
		}
		expect(builtValue(state)).toBe(`${product}/${version} ${contact}`);
	},
);

Then(
	/^the value is "n8n-nodes-metno\/" followed by the version, one space, "([^"]*)", "@" and "([^"]*)"$/,
	(state: UserAgentState, localPart: string, host: string) => {
		expect(builtValue(state)).toBe(`${product}/${packageVersion()} ${localPart}@${host}`);
	},
);

// The scenario writes the value for version 0.1.0. The version is the one package.json holds,
// so the step puts that version in place of 0.1.0 and then compares the whole value. While
// package.json says 0.1.0, this is the exact text of the scenario.
Then(
	/^with version 0\.1\.0 the value is exactly "([^"]*)"$/,
	(state: UserAgentState, exact: string) => {
		const written = `${product}/0.1.0 `;
		expect(exact.startsWith(written), 'the scenario value does not start with the product and 0.1.0').toBe(true);
		const expected = `${product}/${packageVersion()} ${exact.slice(written.length)}`;
		expect(builtValue(state)).toBe(expected);
	},
);

Then('the value contains no tab, no line feed and no trailing space', (state: UserAgentState) => {
	const value = builtValue(state);
	expect(value).not.toContain('\t');
	expect(value).not.toContain('\n');
	expect(value.endsWith(' '), 'the value ends with a space').toBe(false);
});
