import { describe, expect, it } from 'vitest';
import { readXml } from '../nodes/MetNorwayWeather/xml.ts';
import { simplifyCap } from '../nodes/MetNorwayWeather/cap.ts';

describe('readXml', () => {
	it('ignores prefixes, decodes entities and character references, keeps CDATA literally', () => {
		const root = readXml(
			'<?xml version="1.0"?><!-- note --><cap:alert xmlns:cap="urn:x"><cap:event>Wind &amp; rain &#248;&#xF8; &quot;&apos;&lt;&gt;</cap:event><headline><![CDATA[Gale &amp; <rain>]]></headline></cap:alert>',
		);
		expect(root?.name).toBe('alert');
		expect(root?.children.find((c) => c.name === 'event')?.text.trim()).toBe(
			'Wind & rain øø "\'<>',
		);
		expect(root?.children.find((c) => c.name === 'headline')?.text).toBe('Gale &amp; <rain>');
	});

	it('gives undefined for text with no element', () => {
		expect(readXml('just text')).toBeUndefined();
	});
});

describe('simplifyCap', () => {
	it('lists areas and gives absent scalars for missing elements', () => {
		const item = simplifyCap(
			'<alert><identifier>a.1</identifier><info><language>en</language><area><areaDesc> C4 </areaDesc></area><area><areaDesc>D2</areaDesc></area></info></alert>',
		);
		expect(item).toStrictEqual({
			identifier: 'a.1',
			info: [{ language: 'en', areaDesc: ['C4', 'D2'] }],
			xml: '<alert><identifier>a.1</identifier><info><language>en</language><area><areaDesc> C4 </areaDesc></area><area><areaDesc>D2</areaDesc></area></info></alert>',
		});
	});
});
