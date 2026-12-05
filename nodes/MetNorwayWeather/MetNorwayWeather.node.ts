// The MET Norway Weather node. Its first resource is Forecast with the operation Get, which asks
// Locationforecast for a point and gives MET's answer unchanged (R-FC-01, R-REQ-03, R-OUT-02,
// R-UI-01). The request is sent through createMetRequester, after the Contact and the
// coordinates have been checked.

import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	INode,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { alertQuery, simplifyAlerts } from './alerts';
import { prepareAltitude } from './altitude';
import { prepareCoordinates } from './coordinates';
import { credentialType, getContact } from './credential';
import { simplifyForecast } from './simplify';
import { createMetRequester } from './transport';

// Statuses that give a body with data (R-OUT-02). Other statuses are reported by ROA-21.
const bodyStatuses = [200, 203];

// The credit and licence that go with the data (R-OUT-05). Other fields of source are ROA-13.
const source = {
	attribution: 'Data from MET Norway',
	licenceUrl: 'https://api.met.no/license_data.html',
};

// Weather Alert Get Many (R-AL-01, R-AL-04, R-OUT-02, R-OUT-11). The query holds the language and
// each filter that is set, in the order of this function. Simplified output gives one item per
// alert, and Raw output gives MET's answer as it was sent.
async function getAlerts(
	context: IExecuteFunctions,
	node: INode,
	itemIndex: number,
	contact: string,
): Promise<INodeExecutionData[]> {
	const text = (name: string, fallback = ''): string =>
		String(context.getNodeParameter(name, itemIndex, fallback)).trim();

	const pairs: Array<[string, string]> = [['lang', text('language', 'en')]];
	for (const [name, parameter] of [
		['event', 'event'],
		['incidentName', 'incidentName'],
		['geographicDomain', 'geographicDomain'],
		['county', 'county'],
	] as const) {
		const value = text(parameter);
		if (value !== '') {
			pairs.push([name, value]);
		}
	}
	const latitude = text('latitude');
	const longitude = text('longitude');
	if (latitude !== '' || longitude !== '') {
		const coordinates = prepareCoordinates(node, latitude, longitude);
		pairs.push(['lat', coordinates.latitude], ['lon', coordinates.longitude]);
	}
	const colour = text('riskMatrixColor').toLowerCase();
	if (colour !== '') {
		pairs.push(['riskMatrixColor', colour]);
	}

	const path = `/metalerts/2.0/current.json?${alertQuery(pairs)}`;
	const send = (options: IHttpRequestOptions): Promise<IN8nHttpFullResponse> =>
		context.helpers.httpRequestWithAuthentication.call(
			context,
			credentialType,
			options,
		) as Promise<IN8nHttpFullResponse>;
	const response = await createMetRequester(send, contact)(path);

	if (!bodyStatuses.includes(response.statusCode)) {
		throw new NodeOperationError(node, `MET Norway answered with status ${response.statusCode}`, {
			itemIndex,
		});
	}

	if (text('output', 'raw') === 'simplified') {
		const includeGeometry = Boolean(context.getNodeParameter('includeGeometry', itemIndex, false));
		return simplifyAlerts(response.body, includeGeometry).map((item) => ({
			json: { ...item, source },
			pairedItem: { item: itemIndex },
		}));
	}
	return [
		{
			json: {
				data: response.body as IDataObject,
				source,
			},
			pairedItem: { item: itemIndex },
		},
	];
}

export class MetNorwayWeather implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'MET Norway Weather',
		name: 'metNorwayWeather',
		icon: 'file:metNorwayWeather.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description: 'Get weather data from MET Norway Weather API',
		defaults: {
			name: 'MET Norway Weather',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: credentialType,
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Forecast',
						value: 'forecast',
					},
					{
						name: 'Weather Alert',
						value: 'weatherAlert',
					},
				],
				default: 'forecast',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['forecast'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get a forecast for a location',
						description: 'Get the forecast for a latitude and longitude',
					},
				],
				default: 'get',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
					},
				},
				options: [
					{
						name: 'Get Many',
						value: 'getMany',
						action: 'Get many current weather alerts',
						description: 'Get the current weather alerts, with optional filters',
					},
				],
				default: 'getMany',
			},
			{
				displayName: 'Detail',
				name: 'detail',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['forecast'],
						operation: ['get'],
					},
				},
				options: [
					{
						name: 'Compact',
						value: 'compact',
						description: 'The values MET gives for each time step, with a shorter range',
					},
					{
						name: 'Complete',
						value: 'complete',
						description: 'All the values MET gives for each time step',
					},
				],
				default: 'compact',
				description: 'Whether to request the compact or the complete forecast',
			},
			{
				displayName: 'Output',
				name: 'output',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['forecast'],
						operation: ['get'],
					},
				},
				options: [
					{
						name: 'Simplified',
						value: 'simplified',
						description:
							'One item per time step, with each value named by its path and its unit in units',
					},
					{
						name: 'Raw',
						value: 'raw',
						description: 'The answer from MET as it was sent, with its source',
					},
				],
				default: 'raw',
				description: 'The form of the output items',
			},
			{
				displayName: 'Latitude',
				name: 'latitude',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['forecast'],
						operation: ['get'],
					},
				},
				default: '',
				placeholder: 'e.g. 60.3913',
				description: 'Latitude in decimal degrees, from -90 to 90, rounded to four decimals',
			},
			{
				displayName: 'Longitude',
				name: 'longitude',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['forecast'],
						operation: ['get'],
					},
				},
				default: '',
				placeholder: 'e.g. 5.3221',
				description: 'Longitude in decimal degrees, from -180 to 180, rounded to four decimals',
			},
			{
				displayName: 'Altitude',
				name: 'altitude',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['forecast'],
						operation: ['get'],
					},
				},
				default: '',
				placeholder: 'e.g. 12',
				description:
					'Altitude in metres, rounded to whole metres. Leave empty to send no altitude.',
			},
			{
				displayName: 'Output',
				name: 'output',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				options: [
					{
						name: 'Simplified',
						value: 'simplified',
						description:
							'One item per alert, with its properties, its alert period and a link to its CAP file',
					},
					{
						name: 'Raw',
						value: 'raw',
						description: 'The answer from MET as it was sent, with its source',
					},
				],
				default: 'raw',
				description: 'The form of the output items',
			},
			{
				displayName: 'Include Geometry',
				name: 'includeGeometry',
				type: 'boolean',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				default: false,
				description:
					'Whether to add the geometry of each alert to its simplified item. Geometries are large.',
			},
			{
				displayName: 'Language',
				name: 'language',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				options: [
					{
						name: 'English',
						value: 'en',
					},
					{
						name: 'Norwegian',
						value: 'no',
					},
				],
				default: 'en',
				description:
					'The language of the alert text. English text spells Norwegian letters out, so Frøya is written Froeya and Rørvik is written Roervik. Search English text for the spelling MET uses there.',
			},
			{
				displayName: 'Event',
				name: 'event',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				default: '',
				placeholder: 'e.g. gale',
				description: 'The event name MET gives the alert, such as gale. Leave empty for every event.',
			},
			{
				displayName: 'Incident Name',
				name: 'incidentName',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				default: '',
				placeholder: 'e.g. storm1',
				description: 'The incident name MET gives the alert. Leave empty for every incident.',
			},
			{
				displayName: 'Geographic Domain',
				name: 'geographicDomain',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				options: [
					{
						name: 'Any',
						value: '',
						description: 'Both land and marine alerts',
					},
					{
						name: 'Land',
						value: 'land',
					},
					{
						name: 'Marine',
						value: 'marine',
					},
				],
				default: '',
				description: 'The area of the alerts',
			},
			{
				displayName: 'County',
				name: 'county',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				default: '',
				placeholder: 'e.g. 46',
				description:
					'The two-digit county code, such as 46. A county code MET does not know gives no alerts rather than a refusal.',
			},
			{
				displayName: 'Latitude',
				name: 'latitude',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				default: '',
				placeholder: 'e.g. 60.3913',
				description:
					'Latitude in decimal degrees, from -90 to 90, rounded to four decimals. Give Longitude with it.',
			},
			{
				displayName: 'Longitude',
				name: 'longitude',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				default: '',
				placeholder: 'e.g. 5.3221',
				description:
					'Longitude in decimal degrees, from -180 to 180, rounded to four decimals. Give Latitude with it.',
			},
			{
				displayName: 'Risk Matrix Colour',
				name: 'riskMatrixColor',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getMany'],
					},
				},
				options: [
					{
						name: 'Any',
						value: '',
						description: 'Every colour',
					},
					{
						name: 'Yellow',
						value: 'yellow',
					},
					{
						name: 'Orange',
						value: 'orange',
					},
					{
						name: 'Red',
						value: 'red',
					},
				],
				default: '',
				description: 'The colour of the alert in the risk matrix. Leave empty for every colour.',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const node = this.getNode();
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			// The Contact is checked before every request (R-ID-07).
			const contact = await getContact(this);
			const resource = String(this.getNodeParameter('resource', itemIndex, 'forecast'));
			if (resource === 'weatherAlert') {
				returnData.push(...(await getAlerts(this, node, itemIndex, contact)));
				continue;
			}
			const detail = String(this.getNodeParameter('detail', itemIndex, 'compact'));
			const output = String(this.getNodeParameter('output', itemIndex, 'raw'));
			const coordinates = prepareCoordinates(
				node,
				this.getNodeParameter('latitude', itemIndex) as string,
				this.getNodeParameter('longitude', itemIndex) as string,
			);
			const altitude = prepareAltitude(node, this.getNodeParameter('altitude', itemIndex, '') as string);

			let query = `lat=${coordinates.latitude}&lon=${coordinates.longitude}`;
			if (altitude !== undefined) {
				query += `&altitude=${altitude}`;
			}
			const path = `/locationforecast/2.0/${detail}?${query}`;

			const send = (options: IHttpRequestOptions): Promise<IN8nHttpFullResponse> =>
				this.helpers.httpRequestWithAuthentication.call(
					this,
					credentialType,
					options,
				) as Promise<IN8nHttpFullResponse>;
			const response = await createMetRequester(send, contact)(path);

			if (!bodyStatuses.includes(response.statusCode)) {
				throw new NodeOperationError(
					node,
					`MET Norway answered with status ${response.statusCode}`,
					{ itemIndex },
				);
			}

			if (output === 'simplified') {
				// One item per time step, each with the same source as the raw item (R-FC-02).
				for (const item of simplifyForecast(response.body)) {
					returnData.push({
						json: { ...item, source },
						pairedItem: { item: itemIndex },
					});
				}
			} else {
				returnData.push({
					json: {
						data: response.body as IDataObject,
						source,
					},
					pairedItem: { item: itemIndex },
				});
			}
		}

		return [returnData];
	}
}
