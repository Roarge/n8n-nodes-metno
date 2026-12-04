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
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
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
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const node = this.getNode();
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			// The Contact is checked before every request (R-ID-07).
			const contact = await getContact(this);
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
