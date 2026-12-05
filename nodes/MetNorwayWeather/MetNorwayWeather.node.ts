// The MET Norway Weather node. Its resource Forecast has the operation Get, which asks
// Locationforecast for a point and gives MET's answer unchanged (R-FC-01, R-REQ-03, R-OUT-02,
// R-UI-01). Its resource Sun and Moon has the operations Get Sun Events and Get Moon Events, which
// ask Sunrise for a point, an optional Date and an optional Offset (R-SM-01, R-SM-02). Its
// resource Text Forecast has the operation Get, which asks the textforecast files for a Forecast Type
// and, for Coast and Sea, a Language (R-TX-01, R-TX-02). The request
// is sent through createMetRequester, after the Contact and the inputs have been checked.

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
import { prepareDate } from './date';
import { credentialType, getContact } from './credential';
import { prepareOffset } from './offset';
import { simplifyForecast } from './simplify';
import { simplifySunMoon, type SunMoonOperation } from './sunMoon';
import { simplifyTextForecast, textForecastFile } from './textForecast';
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
					{
						name: 'Sun and Moon',
						value: 'sunAndMoon',
					},
					{
						name: 'Text Forecast',
						value: 'textForecast',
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
						resource: ['sunAndMoon'],
					},
				},
				options: [
					{
						name: 'Get Sun Events',
						value: 'sun',
						action: 'Get sun events for a location and date',
						description: 'Get the sunrise, sunset and solar noon and midnight',
					},
					{
						name: 'Get Moon Events',
						value: 'moon',
						action: 'Get moon events for a location and date',
						description: 'Get the moonrise, moonset and high and low moon',
					},
				],
				default: 'sun',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['textForecast'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get a text forecast',
						description: 'Get a written forecast for coast, sea or land',
					},
				],
				default: 'get',
			},
			{
				displayName: 'Forecast Type',
				name: 'forecastType',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['textForecast'],
						operation: ['get'],
					},
				},
				options: [
					{
						name: 'Coast',
						value: 'coast',
					},
					{
						name: 'Land Overview',
						value: 'landOverview',
					},
					{
						name: 'Sea',
						value: 'sea',
					},
					{
						name: 'Sea in WMO Terms',
						value: 'seaWmo',
					},
					{
						name: 'Severe Weather Outlook',
						value: 'severeWeatherOutlook',
					},
				],
				default: 'landOverview',
				description: 'The written forecast to fetch',
			},
			{
				displayName: 'Language',
				name: 'language',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['textForecast'],
						operation: ['get'],
						forecastType: ['coast', 'sea'],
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
				description: 'The language of the Coast or Sea forecast',
			},
			{
				displayName: 'Include Geometry',
				name: 'includeGeometry',
				type: 'boolean',
				displayOptions: {
					show: {
						resource: ['textForecast'],
						operation: ['get'],
					},
				},
				default: false,
				description:
					'Whether to add the geometry of each area, as MET gives it, to its simplified item',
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
						resource: ['forecast', 'sunAndMoon', 'textForecast'],
						operation: ['get', 'sun', 'moon'],
					},
				},
				options: [
					{
						name: 'Simplified',
						value: 'simplified',
						description:
							'Forecast: one item per time step, with each value named by its path and its unit in units. Sun and Moon: four items, one per event. Text Forecast: one item per area.',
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
						resource: ['forecast', 'sunAndMoon'],
						operation: ['get', 'sun', 'moon'],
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
						resource: ['forecast', 'sunAndMoon'],
						operation: ['get', 'sun', 'moon'],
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
				displayName: 'Date',
				name: 'date',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['sunAndMoon'],
						operation: ['sun', 'moon'],
					},
				},
				default: '',
			},
			{
				displayName: 'Offset',
				name: 'offset',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['sunAndMoon'],
						operation: ['sun', 'moon'],
					},
				},
				default: '',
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
			const output = String(this.getNodeParameter('output', itemIndex, 'raw'));

			let path: string;
			let simplify: (body: unknown) => IDataObject[];
			if (resource === 'textForecast') {
				// Forecast Type and Language choose the file, and Include Geometry the items (R-TX-01,
				// R-TX-02, R-OUT-11). Language is used only for Coast and Sea.
				const forecastType = String(this.getNodeParameter('forecastType', itemIndex, 'landOverview'));
				const language = String(this.getNodeParameter('language', itemIndex, 'en'));
				const includeGeometry = this.getNodeParameter('includeGeometry', itemIndex, false) === true;
				path = `/textforecast/3.0/${textForecastFile(forecastType, language)}.json`;
				simplify = (body) => simplifyTextForecast(body, includeGeometry);
			} else {
				const coordinates = prepareCoordinates(
					node,
					this.getNodeParameter('latitude', itemIndex) as string,
					this.getNodeParameter('longitude', itemIndex) as string,
				);
				if (resource === 'sunAndMoon') {
					// Date and Offset are checked before any request (R-SM-01, R-SM-02).
					const operation = String(this.getNodeParameter('operation', itemIndex, 'sun')) as SunMoonOperation;
					const date = prepareDate(node, String(this.getNodeParameter('date', itemIndex, '')));
					const offset = String(this.getNodeParameter('offset', itemIndex, ''));
					let query = `lat=${coordinates.latitude}&lon=${coordinates.longitude}`;
					if (date !== undefined) {
						query += `&date=${date}`;
					}
					if (offset !== '') {
						query += `&offset=${prepareOffset(node, offset)}`;
					}
					path = `/sunrise/3.0/${operation}?${query}`;
					simplify = (body) => simplifySunMoon(body, operation);
				} else {
					const detail = String(this.getNodeParameter('detail', itemIndex, 'compact'));
					const altitude = prepareAltitude(node, this.getNodeParameter('altitude', itemIndex, '') as string);
					let query = `lat=${coordinates.latitude}&lon=${coordinates.longitude}`;
					if (altitude !== undefined) {
						query += `&altitude=${altitude}`;
					}
					path = `/locationforecast/2.0/${detail}?${query}`;
					simplify = (body) => simplifyForecast(body);
				}
			}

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
				// One item per time step or per event, each with the same source as the raw item
				// (R-FC-02, R-SM-03).
				for (const item of simplify(response.body)) {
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
