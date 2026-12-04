// Step definitions for features/contact.feature.
import { expect } from 'vitest';
import { Given, Then, When } from 'quickpickle';
import { checkContact } from '../../credentials/contact.ts';

interface ContactRow {
	'local part': string;
	host: string;
	outcome: string;
}

// The Contacts of a scenario, the decisions made for them and the table rows, kept in the world
// of the scenario. The single-text step "the Contact is "<text>"" is defined in
// test/acceptance/ROA-6, which keeps the text in state.contact.
interface ContactWorld {
	contact?: string;
	contacts?: string[];
	decisions?: boolean[];
	rows?: ContactRow[];
}

// Descriptions used in the "would not stay on one header line" scenario.
const insertions: Record<string, string> = {
	'a tab character (U+0009)': '\t',
	'a line feed (U+000A)': '\n',
	'a carriage return and a line feed': '\r\n',
	'the character U+0000': '\u0000',
};

// The Contacts of the scenario: a list given by a Given step or a table, or the one text in
// state.contact.
function contactsOf(state: ContactWorld): string[] {
	if (state.contacts !== undefined) {
		return state.contacts;
	}
	if (state.contact === undefined) {
		throw new Error('The scenario gave no Contact');
	}
	return [state.contact];
}

Given(/^the Contact is (the empty text|three spaces)$/, (state: ContactWorld, kind: string) => {
	state.contacts = [kind === 'three spaces' ? '   ' : ''];
});

Given(
	/^the Contact is "https:\/\/vaerlogg\.no\/" followed by (\d+) letters "a", with (\d+) spaces before and after it$/,
	(state: ContactWorld, count: string, pad: string) => {
		const space = ' '.repeat(Number(pad));
		state.contacts = [space + 'https://vaerlogg.no/' + 'a'.repeat(Number(count)) + space];
	},
);

Given(
	/^the Contact is "https:\/\/vaerlogg\.no" then (.+) then "\/kontakt"$/,
	(state: ContactWorld, description: string) => {
		const inserted = insertions[description];
		if (inserted === undefined) {
			throw new Error(`No character is defined for "${description}"`);
		}
		state.contacts = ['https://vaerlogg.no' + inserted + '/kontakt'];
	},
);

Given(
	/^these Contacts, each made of a local part, "@" and a host$/,
	(state: ContactWorld, table: { hashes(): ContactRow[] }) => {
		const rows = table.hashes();
		state.rows = rows;
		state.contacts = rows.map((row) => `${row['local part']}@${row.host}`);
	},
);

When(/^the node decides whether the Contact can be used$/, (state: ContactWorld) => {
	state.decisions = contactsOf(state).map((contact) => checkContact(contact).usable);
});

When(/^the node decides whether each Contact can be used$/, (state: ContactWorld) => {
	state.decisions = contactsOf(state).map((contact) => checkContact(contact).usable);
});

Then(/^the Contact is (accepted|refused)$/, (state: ContactWorld, outcome: string) => {
	expect(state.decisions).toHaveLength(1);
	expect(state.decisions?.[0]).toBe(outcome === 'accepted');
});

Then(/^each Contact gets the outcome in its row$/, (state: ContactWorld) => {
	const rows = state.rows ?? [];
	const decisions = state.decisions ?? [];
	const contacts = contactsOf(state);
	expect(decisions).toHaveLength(rows.length);
	rows.forEach((row, index) => {
		const expected = row.outcome === 'accepted';
		expect(decisions[index], `${contacts[index]} should be ${row.outcome}`).toBe(expected);
	});
});
