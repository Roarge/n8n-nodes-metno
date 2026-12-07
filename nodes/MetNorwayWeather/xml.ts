// A small reader for the CAP files of Weather Alert Get (R-AL-09). It keeps elements, their
// children and their text. Namespace prefixes are dropped from element names, entities and numeric
// character references are decoded in text, CDATA is kept literally, and comments, processing
// instructions and declarations are skipped. Text is returned as it stands; trimming is left to
// the caller.

/** An element of a CAP file: its local name, its text and its child elements in order. */
export interface XmlElement {
	name: string;
	text: string;
	children: XmlElement[];
}

const namedEntities: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
};

// Decodes the entities and numeric character references of a run of text. An unknown entity, or a
// reference outside Unicode, is kept as it was written.
function decodeText(text: string): string {
	return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (whole, reference: string) => {
		if (reference.startsWith('#')) {
			const code = reference.startsWith('#x')
				? Number.parseInt(reference.slice(2), 16)
				: Number.parseInt(reference.slice(1), 10);
			return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
		}
		return namedEntities[reference] ?? whole;
	});
}

// The part of a name after its prefix, such as `alert` for `cap:alert`.
function localName(name: string): string {
	return name.slice(name.lastIndexOf(':') + 1);
}

/**
 * The root element of an XML text, or undefined when the text has no element. Elements are read
 * in document order; a closing tag that matches nothing open is ignored.
 */
export function readXml(text: string): XmlElement | undefined {
	const document: XmlElement = { name: '', text: '', children: [] };
	const open: XmlElement[] = [document];
	const token =
		/<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/\s*([^\s>]+)\s*>|<([^\s/>]+)[^>]*?(\/?)>|([^<]+)/g;
	for (const match of text.matchAll(token)) {
		const [, cdata, closing, opening, selfClosing, plain] = match;
		const current = open[open.length - 1] as XmlElement;
		if (cdata !== undefined) {
			current.text += cdata;
		} else if (plain !== undefined) {
			current.text += decodeText(plain);
		} else if (closing !== undefined) {
			if (open.length > 1) {
				open.pop();
			}
		} else if (opening !== undefined) {
			const element: XmlElement = { name: localName(opening), text: '', children: [] };
			current.children.push(element);
			if (selfClosing !== '/') {
				open.push(element);
			}
		}
	}
	return document.children[0];
}
