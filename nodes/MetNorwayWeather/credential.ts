import { NodeOperationError } from 'n8n-workflow';
import type { IExecuteFunctions } from 'n8n-workflow';
import { checkContact } from '../../credentials/contact';

// The name of the credential type, as the credential file gives it.
export const credentialType = 'metNorwayWeatherApi';

// The message and description that name the Contact field and say what a usable Contact looks
// like (R-ID-07).
const refusedMessage = 'The Contact in the MET Norway Weather API credential cannot be used';
const refusedDescription =
	'Enter an email address or a web address where MET Norway can reach whoever runs this n8n instance.';

/**
 * Returns the Contact of the MET Norway Weather API credential, for the User-Agent of a request.
 *
 * It is called before every request. When no credential is selected, or the Contact cannot be
 * used, it throws an input error before any request is made (R-ID-07). The error is a
 * NodeOperationError, not a NodeApiError, because no response from MET exists.
 */
export async function getContact(
	context: Pick<IExecuteFunctions, 'getCredentials' | 'getNode'>,
): Promise<string> {
	const node = context.getNode();
	let credentials: { contact?: unknown } | undefined;
	try {
		credentials = (await context.getCredentials(credentialType)) as { contact?: unknown };
	} catch {
		credentials = undefined;
	}
	const contact = typeof credentials?.contact === 'string' ? credentials.contact : '';
	const check = checkContact(contact);
	if (!check.usable) {
		throw new NodeOperationError(node, refusedMessage, { description: refusedDescription });
	}
	return contact.trim();
}
