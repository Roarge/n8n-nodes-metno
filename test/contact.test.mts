import { describe, expect, it } from 'vitest';
import { checkContact } from '../credentials/contact.ts';

function usable(contact: string): boolean {
	return checkContact(contact).usable;
}

describe('checkContact: choices the issue leaves open', () => {
	it('trims surrounding whitespace, including tabs and line breaks, before judging', () => {
		expect(usable('\t https://vaerlogg.no/kontakt \n')).toBe(true);
	});

	it('refuses a Contact that is empty once trimmed and says why', () => {
		const result = checkContact(' \t\n ');
		expect(result.usable).toBe(false);
		expect(result).toHaveProperty('reason');
	});

	it('counts length in characters, so an astral character counts once', () => {
		const emoji = '\u{1F600}';
		expect(usable('https://vaerlogg.no/' + emoji.repeat(180))).toBe(true);
		expect(usable('https://vaerlogg.no/' + emoji.repeat(181))).toBe(false);
	});

	it.each([
		'\u0085', // next line (C1 control)
		'\u007F', // delete
		'\u2028', // line separator
		'\u2029', // paragraph separator
	])('refuses the character %j inside a Contact', (inserted) => {
		expect(usable('https://vaerlogg.no' + inserted + '/kontakt')).toBe(false);
	});

	it('accepts a scheme in any letter case', () => {
		expect(usable('HTTPS://vaerlogg.no')).toBe(true);
	});

	it('ignores a port when judging the host', () => {
		expect(usable('vaerlogg.no:8080')).toBe(true);
		expect(usable('https://vaerlogg.no:8443/kontakt')).toBe(true);
		expect(usable('https://example.com:8080/kontakt')).toBe(false);
	});

	it('ignores the user part of a web address with a scheme when judging the host', () => {
		expect(usable('https://drift@vaerlogg.no')).toBe(true);
		expect(usable('https://drift@example.com')).toBe(false);
	});

	it('treats a trailing dot on a host as the same host', () => {
		expect(usable('vaerlogg.no.')).toBe(true);
		expect(usable('example.com.')).toBe(false);
	});

	it('refuses a host with an empty label', () => {
		expect(usable('.no')).toBe(false);
		expect(usable('vaerlogg..no')).toBe(false);
	});

	it('refuses a host that contains whitespace', () => {
		expect(usable('https://vaer logg.no')).toBe(false);
	});

	it('refuses an email form with more than one @', () => {
		expect(usable('drift@vaerlogg@vaerlogg.no')).toBe(false);
	});

	it('reads a value with an @ in its path as an email only when there is no scheme and no slash-free host', () => {
		// No scheme, one @: judged as an email, so the host after the @ must have a dot.
		expect(usable('vaerlogg.no/a@b')).toBe(false);
		// A scheme makes it a web address, and the @ is in the path.
		expect(usable('https://vaerlogg.no/a@b')).toBe(true);
	});

	it('refuses reserved hosts whatever the letter case', () => {
		expect(usable('EXAMPLE.COM')).toBe(false);
		expect(usable('https://Vaerlogg.TEST/kontakt')).toBe(false);
		expect(usable('App.LocalHost')).toBe(false);
	});

	it('refuses a subdomain of a reserved example domain', () => {
		expect(usable('sub.example.com')).toBe(false);
		expect(usable('drift@deep.sub.example.org')).toBe(false);
	});

	it('refuses localhost as a host even when it has a dot-free name', () => {
		expect(usable('localhost')).toBe(false);
		expect(usable('localhost.localdomain')).toBe(true);
	});

	it('refuses the banned client names whatever the letter case', () => {
		expect(usable('OKHTTP')).toBe(false);
		expect(usable('JaVa/1.0')).toBe(false);
		expect(usable('dAlViK/2.1.0/extra')).toBe(false);
	});

	it('refuses MET example contacts ignoring case and surrounding whitespace', () => {
		expect(usable('  ACMEWEATHERSITE.COM  ')).toBe(false);
		expect(usable('GitHub.com/AcmeWeatherApp')).toBe(false);
	});

	it('refuses the banned words wherever they appear, ignoring case', () => {
		expect(usable('https://vaerlogg.no/MOZILLA')).toBe(false);
		expect(usable('https://vaerlogg.no/x/MyTestApp/y')).toBe(false);
	});

	it('gives a reason for every refusal', () => {
		for (const refused of ['', 'vaerlogg', 'https://example.com', 'JAVA', 'a\tb.no']) {
			const result = checkContact(refused);
			expect(result.usable, refused).toBe(false);
			if (!result.usable) {
				expect(result.reason.length, refused).toBeGreaterThan(0);
			}
		}
	});
});
