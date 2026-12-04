import { describe, expect, it } from 'vitest';
import { NodeOperationError, type INode } from 'n8n-workflow';
import packageJson from '../package.json';
import { MetNorwayWeatherApi } from '../credentials/MetNorwayWeatherApi.credentials.ts';
import { getContact } from '../nodes/MetNorwayWeather/credential.ts';

const usableContact = 'https://vaerlogg.no/kontakt';
const refusedMessage = 'The Contact in the MET Norway Weather API credential cannot be used';
const refusedDescription =
	'Enter an email address or a web address where MET Norway can reach whoever runs this n8n instance.';

const credential = new MetNorwayWeatherApi();

type Authenticate = (
	credentials: Record<string, unknown>,
	requestOptions: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

const node: INode = {
	id: 'unit-test-node',
	name: 'MET Norway Weather',
	type: 'n8n-nodes-metno.metNorwayWeather',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function contextWith(credentials: Record<string, unknown> | undefined) {
	const context = {
		getNode: () => node,
		getCredentials: async (type: string) => {
			if (credentials === undefined) {
				throw new NodeOperationError(node, `Node does not have any credentials set for "${type}"`);
			}
			return credentials;
		},
	};
	return context as unknown as Parameters<typeof getContact>[0];
}

describe('MetNorwayWeatherApi credential type', () => {
	it('has the name and display name of the credential', () => {
		expect(credential.name).toBe('metNorwayWeatherApi');
		expect(credential.displayName).toBe('MET Norway Weather API');
	});

	it('has one required plain-text Contact field that starts empty', () => {
		expect(credential.properties).toHaveLength(1);
		expect(credential.properties[0]).toMatchObject({
			displayName: 'Contact',
			name: 'contact',
			type: 'string',
			required: true,
			default: '',
		});
		expect(credential.properties[0]?.typeOptions?.password).not.toBe(true);
	});

	it('has a declarative test request with no expressions, for the Locationforecast status', () => {
		const test = credential.test as { request: Record<string, unknown> };
		expect(test.request).toMatchObject({
			method: 'GET',
			url: 'https://api.met.no/weatherapi/locationforecast/2.0/status.json',
		});
		for (const value of Object.values(test.request)) {
			if (typeof value === 'string') expect(value.startsWith('=')).toBe(false);
		}
	});

	it('sends the User-Agent with the version and a usable Contact', async () => {
		const authenticate = credential.authenticate as unknown as Authenticate;
		const options = await authenticate(
			{ contact: `  ${usableContact}  ` },
			{ method: 'GET', url: 'https://api.met.no/x', headers: {} },
		);
		expect(options.headers).toEqual({
			'User-Agent': `n8n-nodes-metno/${packageJson.version} ${usableContact}`,
		});
	});

	it.each(['MyTestApp', 'https://vaerlogg.test', 'Mozilla/5.0', ''])(
		'refuses the Contact %j by rejecting before any request',
		async (contact) => {
			const authenticate = credential.authenticate as unknown as Authenticate;
			await expect(
				authenticate({ contact }, { method: 'GET', url: 'https://api.met.no/x', headers: {} }),
			).rejects.toThrow();
		},
	);
});

describe('getContact', () => {
	it('resolves to the Contact of the credential', async () => {
		await expect(getContact(contextWith({ contact: usableContact }))).resolves.toBe(usableContact);
	});

	it('rejects with an input error when no credential is selected', async () => {
		const error = await getContact(contextWith(undefined)).catch((caught: unknown) => caught);
		expect(error).toBeInstanceOf(NodeOperationError);
		expect(error).toMatchObject({ message: refusedMessage, description: refusedDescription });
	});

	it('rejects with the same input error for a Contact the node refuses', async () => {
		const error = await getContact(contextWith({ contact: 'MyTestApp' })).catch(
			(caught: unknown) => caught,
		);
		expect(error).toBeInstanceOf(NodeOperationError);
		expect(error).toMatchObject({ message: refusedMessage, description: refusedDescription });
	});

	it('rejects when the Contact is missing from the credential data', async () => {
		await expect(getContact(contextWith({}))).rejects.toMatchObject({ message: refusedMessage });
	});
});
