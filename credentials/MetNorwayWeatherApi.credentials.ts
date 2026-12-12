// The MET Norway Weather API credential (R-ID-01, R-ID-02, R-ID-08, R-ID-09). It holds the one
// field MET needs to reach the operator of the n8n installation. The package holds no contact of
// its own.

import type {
	IAuthenticate,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';
import { checkContact } from './contact';
import { buildUserAgent } from './userAgent';

// The status of Locationforecast is the smallest response in scope (R-ID-08).
const statusUrl = 'https://api.met.no/weatherapi/locationforecast/2.0/status.json';

const contactRefused = 'The Contact in the MET Norway Weather API credential cannot be used.';

export class MetNorwayWeatherApi implements ICredentialType {
	name = 'metNorwayWeatherApi';

	displayName = 'MET Norway Weather API';

	icon = {
		light: 'file:metNorwayWeatherApi.light.svg',
		dark: 'file:metNorwayWeatherApi.dark.svg',
	} as const;

	documentationUrl = 'https://github.com/Roarge/n8n-nodes-metno#readme';

	properties: INodeProperties[] = [
		{
			displayName: 'Contact',
			name: 'contact',
			type: 'string',
			default: '',
			required: true,
		},
	];

	// A declarative test, so n8n sends the request through authenticate. authenticate refuses a
	// Contact the node would refuse, before anything is sent (R-ID-09).
	test: ICredentialTestRequest = {
		request: {
			method: 'GET',
			url: statusUrl,
		},
	};

	authenticate: IAuthenticate = async (credentials, requestOptions) => {
		const contact = typeof credentials.contact === 'string' ? credentials.contact : '';
		const check = checkContact(contact);
		if (!check.usable) {
			throw new Error(`${contactRefused} ${check.reason}`);
		}
		return {
			...requestOptions,
			headers: {
				...(requestOptions.headers ?? {}),
				'User-Agent': buildUserAgent(contact),
			},
		};
	};
}
