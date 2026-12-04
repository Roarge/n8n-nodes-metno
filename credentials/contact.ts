// Decides whether the Contact of the MET Norway Weather API credential can be used (R-ID-04 to
// R-ID-06). The check is a pure function: it makes no request and reads no file or environment
// variable. Every request and the credential test rely on its answer.

export type ContactCheck = { usable: true } | { usable: false; reason: string };

const MAX_LENGTH = 200;

// True for C0 and C1 control characters, and the Unicode line and paragraph separators.
function isControlCharacter(character: string): boolean {
	const code = character.codePointAt(0) ?? 0;
	return code <= 0x1f || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
}

// A scheme is http:// or https://, in any letter case.
const SCHEME = /^https?:\/\//i;

// Characters a host never contains. A host that has one of them is not a host.
const HOST_CHARACTER = /^[^\s/\\?#@:[\]]+$/;

// MET's own example contacts (https://api.met.no/doc/TermsOfService), compared in full.
const EXAMPLE_CONTACTS = ['acmeweathersite.com', 'support@acmeweathersite.com', 'github.com/acmeweatherapp'];

// Any contact containing one of these words is refused. MET names MyTestApp as a cause of 403,
// and mozilla stands for mimicking a browser.
const BANNED_WORDS = ['mytestapp', 'mozilla'];

// Generic client names MET bans. A contact is refused when it equals one of them or starts with
// one followed by "/".
const BANNED_CLIENTS = ['okhttp', 'dalvik', 'fhttp', 'java'];

// Hosts reserved for examples, and the domains below them.
const RESERVED_DOMAINS = ['example.com', 'example.net', 'example.org'];
const RESERVED_TOP_LEVEL = ['example', 'test', 'invalid', 'localhost'];

function refuse(reason: string): ContactCheck {
	return { usable: false, reason };
}

function isReservedHost(host: string): boolean {
	const reservedDomain = RESERVED_DOMAINS.some((domain) => host === domain || host.endsWith('.' + domain));
	const reservedName = host === 'localhost' || RESERVED_TOP_LEVEL.some((name) => host.endsWith('.' + name));
	return reservedDomain || reservedName;
}

// Returns the reason the host cannot be used, or undefined when it is a dotted host.
function hostProblem(host: string): string | undefined {
	if (host === '') {
		return 'The Contact has no host.';
	}
	if (!HOST_CHARACTER.test(host)) {
		return 'The host of the Contact contains a character that a host does not have.';
	}
	if (!host.includes('.')) {
		return 'The host of the Contact must contain a dot.';
	}
	if (host.split('.').some((label) => label === '')) {
		return 'The host of the Contact has an empty part between dots.';
	}
	return undefined;
}

/**
 * Returns whether the Contact may be used, and the reason when it may not.
 *
 * The value is trimmed first. A Contact is an email address (one @, a non-empty local part, a
 * host) or a web address (with or without http:// or https://, a host, and optionally a path).
 * The host is what the reserved-host rule reads.
 */
export function checkContact(value: string): ContactCheck {
	const contact = value.trim();
	if (contact === '') {
		return refuse('The Contact is empty.');
	}
	// Characters, not UTF-16 code units, so an astral symbol counts once.
	if ([...contact].length > MAX_LENGTH) {
		return refuse(`The Contact is longer than ${MAX_LENGTH} characters.`);
	}
	if ([...contact].some(isControlCharacter)) {
		return refuse('The Contact contains a control character or a line break.');
	}

	const lower = contact.toLowerCase();
	if (EXAMPLE_CONTACTS.includes(lower)) {
		return refuse("The Contact is one of MET's example contacts.");
	}
	if (BANNED_WORDS.some((word) => lower.includes(word))) {
		return refuse('The Contact contains a word that MET bans from User-Agents.');
	}
	if (BANNED_CLIENTS.some((client) => lower === client || lower.startsWith(client + '/'))) {
		return refuse('The Contact starts with a generic client name that MET bans.');
	}

	// An @ with no scheme makes an email address. Otherwise it is a web address, and an @ may
	// only appear as the user part before the host.
	let host: string;
	if (!SCHEME.test(contact) && contact.includes('@')) {
		const parts = contact.split('@');
		if (parts.length !== 2) {
			return refuse('An email address has exactly one @.');
		}
		if (parts[0] === '') {
			return refuse('The email address has no local part.');
		}
		host = parts[1];
	} else {
		const authority = contact.replace(SCHEME, '').split(/[/?#]/)[0];
		// Drop the user part and the port: a host is the name alone.
		host = authority.slice(authority.lastIndexOf('@') + 1).replace(/:\d*$/, '');
	}

	// One trailing dot names the same host, so it is dropped before the checks.
	host = host.toLowerCase().replace(/\.$/, '');
	const problem = hostProblem(host);
	if (problem !== undefined) {
		return refuse(problem);
	}
	if (isReservedHost(host)) {
		return refuse('The host is reserved for examples and reaches no one MET could contact.');
	}
	return { usable: true };
}
