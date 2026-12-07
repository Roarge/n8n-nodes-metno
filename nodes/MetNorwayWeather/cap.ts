// Reads one CAP file of Weather Alert Get (R-AL-07, R-AL-08). The alert is named by its id or by a
// CAP URL, whose `cap` value is the id. The simplified item holds the identifier, the sent time,
// the status and message type, one entry for each info block, and the whole XML as sent.

import { NodeOperationError, type IDataObject, type INode } from 'n8n-workflow';
import { readXml, type XmlElement } from './xml';

// The characters an alert id may have (R-AL-07).
const alertIdForm = /^[A-Za-z0-9._-]+$/;

/**
 * The alert id of a Get input: the text as given, or the `cap` value of a URL given with http or
 * https. Any other text is refused with an input error before a request is made (R-AL-07).
 */
export function capIdOf(node: INode, input: string): string {
	const text = input.trim();
	let id = text;
	if (/^https?:\/\//i.test(text)) {
		let cap: string | null = null;
		try {
			cap = new URL(text).searchParams.get('cap');
		} catch {
			cap = null;
		}
		if (cap === null) {
			throw new NodeOperationError(
				node,
				'Alert ID or URL must give an alert id or a CAP URL with a cap value, such as the capUrl of Get Many',
			);
		}
		id = cap;
	}
	if (!alertIdForm.test(id)) {
		throw new NodeOperationError(
			node,
			'An alert id has only letters, digits, dots, hyphens and underscores, such as 2.49.0.1.578.0.261203220000.0847_1_0',
		);
	}
	return id;
}

// The text of the first child with this name, trimmed. Undefined when there is no such child.
function textOf(element: XmlElement, name: string): string | undefined {
	const child = element.children.find((candidate) => candidate.name === name);
	return child === undefined ? undefined : child.text.trim();
}

// One info block: its scalar fields when MET sent them, and every area description in order.
function infoEntry(info: XmlElement): IDataObject {
	const entry: IDataObject = {};
	for (const field of ['language', 'event', 'severity', 'certainty', 'onset', 'expires', 'headline']) {
		const value = textOf(info, field);
		if (value !== undefined) {
			entry[field] = value;
		}
	}
	entry.areaDesc = info.children
		.filter((child) => child.name === 'area')
		.flatMap((area) => area.children.filter((child) => child.name === 'areaDesc'))
		.map((areaDesc) => areaDesc.text.trim());
	return entry;
}

/**
 * The simplified item of a CAP file, without `source`. Scalars are absent when MET leaves their
 * element out; `info` and each entry's `areaDesc` are always lists. Throws when the body has no
 * alert element.
 */
export function simplifyCap(body: unknown): IDataObject {
	const alert = typeof body === 'string' ? readXml(body) : undefined;
	if (alert === undefined || alert.name !== 'alert') {
		throw new Error('The answer from MET Norway has no alert element');
	}
	const item: IDataObject = {};
	for (const field of ['identifier', 'sent', 'status', 'msgType']) {
		const value = textOf(alert, field);
		if (value !== undefined) {
			item[field] = value;
		}
	}
	item.info = alert.children.filter((child) => child.name === 'info').map(infoEntry);
	item.xml = body as string;
	return item;
}
