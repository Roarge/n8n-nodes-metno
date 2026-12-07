// Reads a CAP alert file for Weather Alert Get (R-AL-07, R-AL-08, R-AL-09, R-ER-09). No XML parser
// is allowed in the node, so this small reader scans the text once. It ignores namespace prefixes,
// decodes the predefined and numeric character references, keeps CDATA literal and trims each
// element's text. Every scan step moves forward through the text, so a damaged body is refused in
// time proportional to its length (ROA-27, criterion 14).

import { NodeOperationError, type IDataObject, type INode } from 'n8n-workflow';

// The alert id or the cap value of a URL: letters, digits, `.`, `-` and `_` only (R-AL-07).
const alertIdForm = /^[A-Za-z0-9._-]+$/;

interface Element {
	name: string;
	text: string;
	children: Element[];
}

/**
 * The alert id that Get asks MET for, read from what the user gave (R-AL-07). A URL gives its `cap`
 * query value, and any other query value is ignored. An id must hold only letters, digits, `.`,
 * `-` and `_`. Anything else, or a URL with no `cap` value, throws an input error before a request
 * is made.
 */
export function capIdOf(node: INode, given: string): string {
	const value = given.trim();
	const refusal = (reason: string): NodeOperationError =>
		new NodeOperationError(node, `Alert ID or URL ${reason}`, {
			description:
				'Give the alert id, such as 2.49.0.1.578.0.261203220000.0847_1_0, or the CAP URL that Get Many gives as capUrl.',
		});

	let id = value;
	if (/^https?:\/\//i.test(value) || value.includes('?')) {
		let url: URL;
		try {
			url = new URL(value);
		} catch {
			throw refusal('is not a valid URL');
		}
		const cap = url.searchParams.get('cap');
		if (cap === null || cap === '') {
			throw refusal('has no cap value in its query');
		}
		id = cap;
	}
	if (!alertIdForm.test(id)) {
		throw refusal('must hold only letters, digits, ".", "-" and "_"');
	}
	return id;
}

// Predefined and numeric character references (R-AL-09). Any other reference is left as it is.
const reference = /&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g;
const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(text: string): string {
	return text.replace(reference, (whole, code: string) => {
		if (code.startsWith('#x')) {
			return codePoint(parseInt(code.slice(2), 16), whole);
		}
		if (code.startsWith('#')) {
			return codePoint(parseInt(code.slice(1), 10), whole);
		}
		return named[code] ?? whole;
	});
}

function codePoint(value: number, whole: string): string {
	return Number.isFinite(value) && value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : whole;
}

// The local name of an element or attribute: the part after the last colon (R-AL-09).
function localName(qualified: string): string {
	const colon = qualified.lastIndexOf(':');
	return colon === -1 ? qualified : qualified.slice(colon + 1);
}

/**
 * The root element of a CAP text, with its children, or undefined when the text is not one
 * well-formed element tree. Comments, processing instructions and the document type are skipped.
 * An unclosed CDATA section or comment, a tag that is not closed, or a second root gives undefined.
 */
function parseTree(text: string): Element | undefined {
	const stack: Element[] = [];
	let root: Element | undefined;
	let position = 0;

	const append = (chunk: string): void => {
		const open = stack[stack.length - 1];
		if (open !== undefined) {
			open.text += chunk;
		} else if (chunk.trim() !== '') {
			// Text outside the root element is not a CAP file.
			throw new Error('text outside the root element');
		}
	};

	try {
		for (;;) {
			const next = text.indexOf('<', position);
			if (next === -1) {
				append(decode(text.slice(position)));
				break;
			}
			append(decode(text.slice(position, next)));
			position = next;

			if (text.startsWith('<![CDATA[', position)) {
				const end = text.indexOf(']]>', position + 9);
				if (end === -1) {
					return undefined;
				}
				append(text.slice(position + 9, end));
				position = end + 3;
			} else if (text.startsWith('<!--', position)) {
				const end = text.indexOf('-->', position + 4);
				if (end === -1) {
					return undefined;
				}
				position = end + 3;
			} else if (text.startsWith('<?', position)) {
				const end = text.indexOf('?>', position + 2);
				if (end === -1) {
					return undefined;
				}
				position = end + 2;
			} else if (text.startsWith('<!', position)) {
				const end = text.indexOf('>', position + 2);
				if (end === -1) {
					return undefined;
				}
				position = end + 1;
			} else if (text.startsWith('</', position)) {
				const end = text.indexOf('>', position + 2);
				const open = stack.pop();
				if (end === -1 || open === undefined || localName(text.slice(position + 2, end).trim()) !== open.name) {
					return undefined;
				}
				position = end + 1;
			} else {
				const end = text.indexOf('>', position + 1);
				if (end === -1) {
					return undefined;
				}
				const inside = text.slice(position + 1, end);
				const nameMatch = /^[^\s/>]+/.exec(inside);
				if (nameMatch === null) {
					return undefined;
				}
				if (stack.length === 0 && root !== undefined) {
					return undefined;
				}
				const element: Element = { name: localName(nameMatch[0]), text: '', children: [] };
				const parent = stack[stack.length - 1];
				if (parent === undefined) {
					root = element;
				} else {
					parent.children.push(element);
				}
				if (!inside.endsWith('/')) {
					stack.push(element);
				}
				position = end + 1;
			}
		}
	} catch {
		return undefined;
	}
	return stack.length === 0 ? root : undefined;
}

// The text of an element, trimmed (R-AL-09).
function textOf(element: Element | undefined): string | undefined {
	return element === undefined ? undefined : element.text.trim();
}

// The first child with a name, or undefined.
function child(element: Element, name: string): Element | undefined {
	return element.children.find((candidate) => candidate.name === name);
}

// The simplified fields of one info block (R-AL-08). A missing element is absent.
function infoFields(info: Element): IDataObject {
	const fields: IDataObject = {};
	for (const name of ['language', 'event', 'severity', 'certainty', 'onset', 'expires', 'headline']) {
		const value = textOf(child(info, name));
		if (value !== undefined) {
			fields[name] = value;
		}
	}
	const areas = info.children.filter((candidate) => candidate.name === 'area');
	const areaDescs = areas
		.map((area) => textOf(child(area, 'areaDesc')))
		.filter((value): value is string => value !== undefined);
	if (areaDescs.length > 0) {
		fields.areaDesc = areaDescs;
	}
	return fields;
}

/**
 * The simplified item of a CAP text, with the whole text as `xml` (R-AL-08), or undefined when the
 * text has no `alert` element (R-ER-09). The item holds identifier, sent, status and msgType when
 * MET sent them, and an info list with one entry per info block in document order.
 */
export function readCap(body: unknown): IDataObject | undefined {
	if (typeof body !== 'string') {
		return undefined;
	}
	const root = parseTree(body);
	if (root === undefined || root.name !== 'alert') {
		return undefined;
	}
	const item: IDataObject = {};
	for (const name of ['identifier', 'sent', 'status', 'msgType']) {
		const value = textOf(child(root, name));
		if (value !== undefined) {
			item[name] = value;
		}
	}
	const infos = root.children.filter((candidate) => candidate.name === 'info');
	if (infos.length > 0) {
		item.info = infos.map((info) => infoFields(info));
	}
	item.xml = body;
	return item;
}
