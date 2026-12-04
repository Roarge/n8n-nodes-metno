// Step definitions for features/contact.feature.
import { expect } from 'vitest';
import { Given, Then, When } from 'quickpickle';
import { checkContact } from '../../credentials/contact.ts';

interface ContactRow {
	'local part': string;
	host: string;
	outcome: string;
}

// The Contacts under test, and what the node decided for each.
let contacts: string[] = [];
let decisions: boolean[] = [];
let rows: ContactRow[] = [];

// Descriptions used in the "would not stay on one header line" scenario.
const insertions: Record<string, string> = {
	'a tab character (U+0009)': '\t',
	'a line feed (U+000A)': '\n',
	'a carriage return and a line feed': '\r\n',
	'the character U+0000': '\u0000',
};

Given(/^the Contact is "([^"]*)"$/, (_state: unknown, contact: string) => {
	contacts = [contact];
});

Given(/^the Contact is (the empty text|three spaces)$/, (_state: unknown, kind: string) => {
	contacts = [kind === 'three spaces' ? '   ' : ''];
});

Given(
	/^the Contact is "https:\/\/vaerlogg\.no\/" followed by (\d+) letters "a", with (\d+) spaces before and after it$/,
	(_state: unknown, count: string, pad: string) => {
		const space = ' '.repeat(Number(pad));
		contacts = [space + 'https://vaerlogg.no/' + 'a'.repeat(Number(count)) + space];
	},
);

Given(
	/^the Contact is "https:\/\/vaerlogg\.no" then (.+) then "\/kontakt"$/,
	(_state: unknown, description: string) => {
		const inserted = insertions[description];
		if (inserted === undefined) {
			throw new Error(`No character is defined for "${description}"`);
		}
		contacts = ['https://vaerlogg.no' + inserted + '/kontakt'];
	},
);

Given(/^these Contacts, each made of a local part, "@" and a host$/, (_state: unknown, table: { hashes(): ContactRow[] }) => {
	rows = table.hashes();
	contacts = rows.map((row) => `${row['local part']}@${row.host}`);
});

When(/^the node decides whether the Contact can be used$/, (_state: unknown) => {
	decisions = contacts.map((contact) => checkContact(contact).usable);
});

When(/^the node decides whether each Contact can be used$/, (_state: unknown) => {
	decisions = contacts.map((contact) => checkContact(contact).usable);
});

Then(/^the Contact is (accepted|refused)$/, (_state: unknown, outcome: string) => {
	expect(decisions).toHaveLength(1);
	expect(decisions[0]).toBe(outcome === 'accepted');
});

Then(/^each Contact gets the outcome in its row$/, (_state: unknown) => {
	expect(decisions).toHaveLength(rows.length);
	rows.forEach((row, index) => {
		const expected = row.outcome === 'accepted';
		expect(decisions[index], `${contacts[index]} should be ${row.outcome}`).toBe(expected);
	});
});
