// Unit tests for credentials/userAgent.ts (R-ID-03). The acceptance scenarios of ROA-6 cover the
// issue's examples; these tests pin the format and the version source directly.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildUserAgent } from '../credentials/userAgent.ts';

const manifest = JSON.parse(
	readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
) as { version: string };

describe('buildUserAgent', () => {
	it('puts the product, the package version and the Contact in that order', () => {
		expect(buildUserAgent('https://vaerlogg.no/kontakt')).toBe(
			`n8n-nodes-metno/${manifest.version} https://vaerlogg.no/kontakt`,
		);
	});

	it('takes the version from package.json', () => {
		expect(buildUserAgent('drift@vaerlogg.no').startsWith(`n8n-nodes-metno/${manifest.version} `)).toBe(true);
	});

	it('removes surrounding whitespace only', () => {
		expect(buildUserAgent(' \t vaerlogg.no/Om \n')).toBe(`n8n-nodes-metno/${manifest.version} vaerlogg.no/Om`);
	});

	it('adds no scheme and keeps the letter case', () => {
		expect(buildUserAgent('VaerLogg.no')).toBe(`n8n-nodes-metno/${manifest.version} VaerLogg.no`);
	});
});
