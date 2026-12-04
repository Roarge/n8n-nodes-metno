// Builds the User-Agent header that every request of the node carries (R-ID-03). The version is
// read from package.json when the module loads, so a release never needs a change here.

import packageJson from '../package.json';

const PRODUCT = 'n8n-nodes-metno';

/**
 * Returns the value of the User-Agent header: `n8n-nodes-metno/<version> <contact>`.
 *
 * The contact is the Contact as the operator typed it, with surrounding whitespace removed and
 * nothing else changed. The caller passes only a Contact that the Contact check accepts.
 */
export function buildUserAgent(contact: string): string {
	return `${PRODUCT}/${packageJson.version} ${contact.trim()}`;
}
