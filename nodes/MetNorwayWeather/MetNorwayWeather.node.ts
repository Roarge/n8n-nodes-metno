// The MET Norway Weather node. Its resource Forecast has the operation Get, which asks
// Locationforecast for a point and gives MET's answer unchanged (R-FC-01, R-REQ-03, R-OUT-02,
// R-UI-01). Its resource Sun and Moon has the operations Get Sun Events and Get Moon Events, which
// ask Sunrise for a point, an optional Date and an optional Offset (R-SM-01, R-SM-02). Its resource
// Ocean Forecast has the operation Get, which asks Oceanforecast for a point (R-OC-01). The request
// is sent through createSpacedRequest, after the Contact and the inputs have been checked.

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
import { alertCurrentPath, alertExamplePath, alertsProduct, simplifyAlerts } from './alerts';
import { capIdOf, readCap } from './cap';
import { prepareAltitude } from './altitude';
import {
	airQualityAreaError,
	airQualityAreaClassText,
	airQualityCoverage,
	airQualityProduct,
	airQualityQuery,
	simplifyAirQuality,
} from './airQuality';
import { statusError, stopsLaterItems, unreadableResponseError, unrecognisedPathError } from './errors';
import { prepareCoordinates } from './coordinates';
import { prepareDate } from './date';
import { credentialType, getContact } from './credential';
import { nowcastCoverage, nowcastProduct, simplifyNowcast } from './nowcast';
import { isInlandAnswer, oceanCoverage, oceanInlandError, oceanProduct, simplifyOcean } from './ocean';
import { prepareOffset } from './offset';
import { fieldNames, pickFields } from './selectFields';
import { simplifyForecast } from './simplify';
import { simplifySunMoon, sunriseProduct, type SunMoonOperation } from './sunMoon';
import { simplifySubseasonal, subseasonalCoverage, subseasonalProduct } from './subseasonal';
import { prepareHarbour, readTideTable, tidePath, tideProduct, unreadableError } from './tide';
import { simplifyTextForecast, textForecastFile, textForecastProduct } from './textForecast';
import { buildSource, creditSource, oceanItemSource, sunMoonItemSource, withStatusWarning } from './source';
import { createSpacedRequest, UnsupportedEncodingError, type MetResponse } from './transport';
import {
	allowedAtText,
	alertMinimumMs,
	entryFor,
	forecastMinimumMs,
	holdMs,
	holdUrl,
	noContentAnswer,
	normalisedUrl,
	pauseMs,
	pauseRequests,
	pausedUntil,
	revalidatedEntry,
	storedEntry,
	storeResponse,
	touchStored,
	type StoredResponse,
} from './store';

// Statuses that give a body with data (R-OUT-02). Other statuses are reported by ROA-21. A 204 has
// no body and gives no items (R-OUT-10).
const bodyStatuses = [200, 203, 204];

// The resources and operations that offer Output and Fields (R-OUT-01). Every one has the same
// three Output choices.
const outputResources = [
	'airQuality',
	'forecast',
	'nowcast',
	'oceanForecast',
	'subseasonalForecast',
	'sunAndMoon',
	'textForecast',
	'tide',
	'weatherAlert',
];
const outputOperations = ['get', 'getAll', 'getExamples', 'getSunEvents', 'getMoonEvents'];

// Successful statuses whose HTML answer is refused, not read as data (R-ER-08). 204 is included
// because R-ER-08 names it.
const htmlStatuses = [200, 203, 204];

// A parameter read as text. An expression that resolves to null counts as left empty, so it gives the
// fallback, as an empty parameter does (ROA-106).
function textParameter(context: IExecuteFunctions, name: string, itemIndex: number, fallback = ''): string {
	const value = context.getNodeParameter(name, itemIndex, fallback);
	return value === null || value === undefined ? fallback : String(value);
}

// The item that Continue On Fail gives for an error, paired with its input item (R-ER-11).
function errorItem(error: Error, itemIndex: number): INodeExecutionData {
	return { json: { error: error.message }, pairedItem: { item: itemIndex } };
}

// A value refused before a request is an input error. One that is already a node error keeps its
// class; any other error is given the message in a NodeOperationError (ROA-71).
function refusalOf(node: INode, error: unknown): NodeOperationError {
	if (error instanceof NodeOperationError) {
		return error;
	}
	return new NodeOperationError(node, error instanceof Error ? error.message : String(error));
}

// The product of Locationforecast, as R-OUT-04 names it in source.
const forecastProduct = 'locationforecast/2.0';

// The path of Weather Alert Get Many (R-AL-01, R-AL-04). The query holds the language and each
// filter that is set, in the order of this function. The answer is then handled as the other
// resources handle theirs.
function alertPath(context: IExecuteFunctions, node: INode, itemIndex: number): string {
	// An expression that resolves to null counts as left empty, so it takes the fallback (ROA-71).
	const text = (name: string, fallback = ''): string => {
		const value = context.getNodeParameter(name, itemIndex, fallback);
		return String(value === null || value === undefined ? fallback : value).trim();
	};

	// Get Many takes only the languages of R-AL-01, en and no. Any other text is refused before a request.
	const language = text('language', 'en');
	if (language !== 'en' && language !== 'no') {
		throw new NodeOperationError(node, 'Language must be English or Norwegian for Weather Alert Get Many', {
			itemIndex,
		});
	}

	return alertCurrentPath(node, text);
}

// The path of Weather Alert Get (R-AL-07). The id is checked before any request; a URL gives its cap value.
function capPath(context: IExecuteFunctions, node: INode, itemIndex: number): string {
	const given = textParameter(context, 'alert', itemIndex);
	return `/metalerts/2.0/current?cap=${encodeURIComponent(capIdOf(node, given))}`;
}

// The product named in the source of the items of each resource (R-OUT-04, ROA-69, ROA-70).
function productOf(resource: string): string | undefined {
	return resource === 'forecast'
		? forecastProduct
		: resource === 'airQuality'
			? airQualityProduct
			: resource === 'oceanForecast'
				? oceanProduct
				: resource === 'tide'
					? tideProduct
					: resource === 'subseasonalForecast'
						? subseasonalProduct
						: resource === 'textForecast'
							? textForecastProduct
							: resource === 'weatherAlert'
								? alertsProduct
								: resource === 'nowcast'
									? nowcastProduct
									: resource === 'sunAndMoon'
										? sunriseProduct
										: undefined;
}

// What the items of one answer are made from: MET's status and body, and the source of the items.
// A body served from the store is given in this shape too, so its items are shaped as a fresh one's.
interface Answer {
	statusCode: number;
	body: unknown;
	source: Record<string, unknown>;
}

// The answer for a body served from the store (R-CA-06, R-CA-08): its source says it came from the
// store, with the time it was first fetched and the time of its last revalidation.
function servedAnswer(entry: StoredResponse, product: string | undefined): Answer {
	return {
		statusCode: entry.status,
		body: entry.body,
		source:
			product === undefined
				? creditSource
				: buildSource({
						receivedAt: entry.fetchedAt,
						headers: { expires: entry.expires, 'last-modified': entry.lastModified },
						product,
						fromStore: true,
						revalidatedAt: entry.revalidatedAt,
					}),
	};
}

export class MetNorwayWeather implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'MET Norway Weather',
		name: 'metNorwayWeather',
		icon: {
			light: 'file:metNorwayWeather.light.svg',
			dark: 'file:metNorwayWeather.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description:
				'Get weather data from MET Norway Weather API. Coordinates are in decimal degrees. The node cannot look up a place name, so give coordinates.',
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
						name: 'Air Quality',
						value: 'airQuality',
					},
					{
						name: 'Forecast',
						value: 'forecast',
					},
					{
						name: 'Nowcast',
						value: 'nowcast',
					},
					{
						name: 'Ocean Forecast',
						value: 'oceanForecast',
					},
					{
						name: 'Subseasonal Forecast',
						value: 'subseasonalForecast',
					},
					{
						name: 'Sun and Moon',
						value: 'sunAndMoon',
					},
					{
						name: 'Text Forecast',
						value: 'textForecast',
					},
					{
						name: 'Tide',
						value: 'tide',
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
						resource: ['airQuality'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get an air quality forecast for a location',
						description:
							'Get the hourly and daily air quality forecast for Norway, by coordinates or by station. Location names and paths in the answer are Norwegian, passed on as MET wrote them, e.g. Vaskerelven. MET states that the availability and content of this product may change without notice.',
					},
				],
				default: 'get',
			},
			{
				displayName: 'Location Type',
				name: 'locationType',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['airQuality'],
						operation: ['get'],
					},
				},
				options: [
					{
						name: 'Coordinates',
						value: 'coordinates',
						description: 'Latitude and longitude of a point in Norway',
					},
					{
						name: 'Station',
						value: 'station',
						description: 'A station code given by MET Norway',
					},
				],
				default: 'coordinates',
				description:
						'How to ask for the location: Coordinates for a point in Norway, e.g. Latitude 60.3913 and Longitude 5.3221, or Station for a station code',
			},
			{
				displayName: 'Area Class',
				name: 'areaClass',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['airQuality'],
						operation: ['get'],
						locationType: ['coordinates'],
					},
				},
				options: [
					{
						name: 'Basic Statistical Unit',
						value: 'grunnkrets',
						description: "The smallest statistical area, MET's grunnkrets, the default",
					},
					{
						name: 'County',
						value: 'fylke',
						description: "MET's fylke, the county",
					},
					{
						name: 'Municipality',
						value: 'kommune',
						description: "MET's kommune, the municipality",
					},
					{
						name: 'Subdistrict',
						value: 'delomrade',
						description: "MET's delomrade, the part of a municipality",
					},
				],
				default: 'grunnkrets',
				description:
						'The area class of the location that MET reports, e.g. Basic Statistical Unit. The Norwegian word from MET is given in each option description.',
			},
			{
				displayName: 'Station',
				name: 'station',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['airQuality'],
						operation: ['get'],
						locationType: ['station'],
					},
				},
				default: '',
				placeholder: 'e.g. ABC123',
				description: 'The station code given by MET Norway, sent as it is given, e.g. ABC123',
			},
			{
				displayName: 'Variable',
				name: 'variable',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['airQuality'],
						operation: ['get'],
					},
				},
				default: '',
				placeholder: 'e.g. no2_concentration',
				description:
						'A variable name to ask for only that variable, e.g. no2_concentration. Leave empty to ask for all variables.',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['subseasonalForecast'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get a subseasonal forecast for a location',
						description: 'Get the daily outlook for the coming weeks, with 24-hour and 7-day values',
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
						resource: ['nowcast'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get a nowcast for a location',
						description: 'Get the nowcast for a latitude and longitude, in five-minute steps',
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
						resource: ['oceanForecast'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get an ocean forecast for a point at sea',
						description: 'Get the waves, sea temperature and currents for a point at sea',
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
						value: 'getSunEvents',
						action: 'Get sun events for a location and date',
						description: 'Get the sunrise, sunset and solar noon and midnight',
					},
					{
						name: 'Get Moon Events',
						value: 'getMoonEvents',
						action: 'Get moon events for a location and date',
						description: 'Get the moonrise, moonset and high and low moon',
					},
				],
				default: 'getSunEvents',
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
						action: 'Get a text forecast for an area',
						description: "Get MET's written forecast for areas, coast, sea or the outlook",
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
						resource: ['tide'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get a tide forecast for a harbour',
						description: 'Get the water level forecast for a harbour, in ten-minute steps',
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
						value: 'getAll',
						action: 'Get many current weather alerts',
						description: 'Get the current weather alerts, with optional filters',
					},
					{
						name: 'Get Examples',
						value: 'getExamples',
						action: 'Get example weather alerts',
						description: 'Get MET Norway example alerts, marked as tests, to build and try workflows without real weather',
					},
					{
						name: 'Get',
						value: 'get',
						action: 'Get a weather alert by ID',
						description:
							'Get the full CAP file of one alert, by its ID or by the CAP URL that Get Many gives',
					},
				],
				default: 'getAll',
			},
			{
				displayName: 'Alert ID or URL',
				name: 'alert',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['get'],
					},
				},
				default: '',
				placeholder: 'e.g. 2.49.0.1.578.0.261203220000.0847_1_0',
				description:
					'The alert ID, e.g. 2.49.0.1.578.0.261203220000.0847_1_0, or the CAP URL that Get Many gives as capUrl, from which the cap value is read',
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
				description:
						'Whether to request the compact or the complete forecast, e.g. Compact for the shorter range. Wind direction is the direction the wind is coming from, in degrees: 270 is a westerly wind.',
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
						description: 'The forecast for the coastal areas, in the Language chosen',
					},
					{
						name: 'Land Overview',
						value: 'landOverview',
						description: 'The overview of the land forecast areas. The text is only in Norwegian.',
					},
					{
						name: 'Sea',
						value: 'sea',
						description: 'The forecast for the sea areas, in the Language chosen',
					},
					{
						name: 'Sea in WMO Terms',
						value: 'seaWmo',
						description: 'The sea forecast in WMO terms',
					},
					{
						name: 'Severe Weather Outlook',
						value: 'severeWeatherOutlook',
						description: 'The outlook for severe weather. MET does not say which language the text is in.',
					},
				],
				default: 'landOverview',
				description:
						'Which of the written forecasts from MET to get, e.g. Land Overview. Coast and Sea text is in Norwegian when the Norwegian Language is chosen, and in English when the English Language is chosen.',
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
						description: 'The text in English',
					},
					{
						name: 'Norwegian',
						value: 'no',
						description: 'The text in Norwegian, passed on as MET wrote it',
					},
				],
				default: 'en',
				description: 'The language of the Coast or Sea forecast, e.g. English. Norwegian text is passed on as MET wrote it.',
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
				description: 'Whether to add the geometry of each area to its simplified item, e.g. for drawing it on a map',
			},
			{
				displayName: 'Output',
				name: 'output',
				type: 'options',
				displayOptions: {
					show: {
						resource: outputResources,
						operation: outputOperations,
					},
				},
				options: [
					{
						name: 'Simplified',
						value: 'simplified',
						description:
							'Air Quality: one item per entry, with each value under its name and its unit in units, and the location. Forecast, Nowcast, Ocean Forecast and Subseasonal Forecast: one item per time step, with each value named by its path and its unit in units. Sun and Moon: four items, one per event. Text Forecast: one item per area, with its title and text as MET sent them. Tide: one item per row of the table. Weather Alert: one item per alert, with its properties, its alert period and a link to its CAP file.',
					},
					{
						name: 'Raw',
						value: 'raw',
						description: 'The answer from MET as it was sent, with its source',
					},
					{
						name: 'Selected Fields',
						value: 'selectedFields',
						description: 'The simplified items, each with only the fields named in Fields, and its source',
					},
				],
				default: 'simplified',
				description:
						'The form of the output items, e.g. Simplified. Forecast and Nowcast: wind direction is the direction the wind is coming from, in degrees. Subseasonal Forecast gives no wind direction. Nowcast: precipitation values come from radar, so they depend on radar coverage, and a missing value means MET gave none, not zero. Ocean Forecast: wave direction is the direction the waves are coming from, and current direction is the direction the current is moving towards. Other resources do not use these directions.',
			},
			{
				displayName: 'Fields',
				name: 'fields',
				type: 'string',
				displayOptions: {
					show: {
						resource: outputResources,
						operation: outputOperations,
						output: ['selectedFields'],
					},
				},
				default: '',
				placeholder: 'e.g. air_temperature, next_1_hours_precipitation_amount',
				description:
					'The names of the simplified fields to keep, separated by commas, e.g. air_temperature. A name that an item does not have is left out of it.',
			},
			{
				displayName: 'Harbour',
				placeholder: 'e.g. Bergen',
				description:
					'The harbour to get the tide forecast for, as MET names it, e.g. Bergen. Upper and lower case are both accepted.',
				name: 'harbour',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['tide'],
						operation: ['get'],
					},
				},
				default: '',
			},
			{
				displayName: 'Latitude',
				name: 'latitude',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['forecast', 'nowcast', 'oceanForecast', 'subseasonalForecast', 'sunAndMoon'],
						operation: ['get', 'getSunEvents', 'getMoonEvents'],
					},
				},
				default: '',
				placeholder: 'e.g. 60.3913',
				description: 'Latitude in decimal degrees, from -90 to 90, rounded to four decimals, e.g. 60.3913. The node cannot look up a place name, so give coordinates.',
			},
			{
				displayName: 'Longitude',
				name: 'longitude',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['forecast', 'nowcast', 'oceanForecast', 'subseasonalForecast', 'sunAndMoon'],
						operation: ['get', 'getSunEvents', 'getMoonEvents'],
					},
				},
				default: '',
				placeholder: 'e.g. 5.3221',
				description: 'Longitude in decimal degrees, from -180 to 180, rounded to four decimals, e.g. 5.3221. The node cannot look up a place name, so give coordinates.',
			},
			{
				displayName: 'Latitude',
				name: 'latitude',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['airQuality'],
						operation: ['get'],
						locationType: ['coordinates'],
					},
				},
				default: '',
				placeholder: 'e.g. 60.3913',
				description: 'Latitude in decimal degrees, from -90 to 90, rounded to four decimals, e.g. 60.3913. The node cannot look up a place name, so give coordinates.',
			},
			{
				displayName: 'Longitude',
				name: 'longitude',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['airQuality'],
						operation: ['get'],
						locationType: ['coordinates'],
					},
				},
				default: '',
				placeholder: 'e.g. 5.3221',
				description: 'Longitude in decimal degrees, from -180 to 180, rounded to four decimals, e.g. 5.3221. The node cannot look up a place name, so give coordinates.',
			},
			{
				displayName: 'Altitude',
				name: 'altitude',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['forecast', 'nowcast', 'subseasonalForecast'],
						operation: ['get'],
					},
				},
				default: '',
				placeholder: 'e.g. 12',
				description:
					'Altitude in metres, rounded to whole metres, e.g. 12. Leave empty to send no altitude.',
			},
			{
				displayName: 'Date',
				placeholder: 'e.g. 2026-12-04',
				description:
					'The day of the events as YYYY-MM-DD, e.g. 2026-12-04. Leave empty to send no date.',
				name: 'date',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['sunAndMoon'],
						operation: ['getSunEvents', 'getMoonEvents'],
					},
				},
				default: '',
			},
			{
				displayName: 'Offset',
				placeholder: 'e.g. +01:00',
				description:
					'The offset from GMT of the times in the answer, as +HH:MM or -HH:MM, e.g. +01:00. Leave empty to send no offset.',
				name: 'offset',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['sunAndMoon'],
						operation: ['getSunEvents', 'getMoonEvents'],
					},
				},
				default: '',
			},
			{
				displayName: 'Include Geometry',
				name: 'includeGeometry',
				type: 'boolean',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getAll', 'getExamples'],
					},
				},
				default: false,
				description:
					'Whether to add the geometry of each alert to its simplified item, e.g. for a map. Geometries are large.',
			},
			{
				displayName: 'Language',
				name: 'language',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getAll', 'getExamples'],
					},
				},
				options: [
					{
						name: 'English',
						value: 'en',
						description: 'The alert text in English',
					},
					{
						name: 'Norwegian',
						value: 'no',
						description: 'The alert text in Norwegian, passed on as MET wrote it',
					},
				],
				default: 'en',
				description:
					'The language of the alert text, e.g. English. English text spells Norwegian letters out, so Frøya is written Froeya and Rørvik is written Roervik. Search English text for the spelling MET uses there.',
			},
			{
				displayName: 'Event',
				name: 'event',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getAll'],
					},
				},
				default: '',
				placeholder: 'e.g. gale',
				description: 'The event name MET gives the alert, e.g. gale. Leave empty for every event.',
			},
			{
				displayName: 'Incident Name',
				name: 'incidentName',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getAll'],
					},
				},
				default: '',
				placeholder: 'e.g. storm1',
				description: 'The incident name MET gives the alert, e.g. storm1. Leave empty for every incident.',
			},
			{
				displayName: 'Geographic Domain',
				name: 'geographicDomain',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getAll'],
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
				description: 'The area of the alerts, e.g. Marine. Any gives both land and marine alerts.',
			},
			{
				displayName: 'County',
				name: 'county',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getAll'],
					},
				},
				default: '',
				placeholder: 'e.g. 46',
				description:
					'The county code, one or two digits, e.g. 3 or 46. One digit is sent with a leading zero, so 3 goes out as 03. A county code MET does not know gives no alerts rather than a refusal.',
			},
			{
				displayName: 'Latitude',
				name: 'latitude',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getAll'],
					},
				},
				default: '',
				placeholder: 'e.g. 60.3913',
				description:
					'Latitude in decimal degrees, from -90 to 90, rounded to four decimals, e.g. 60.3913. The node cannot look up a place name, so give coordinates. Give Longitude with it.',
			},
			{
				displayName: 'Longitude',
				name: 'longitude',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getAll'],
					},
				},
				default: '',
				placeholder: 'e.g. 5.3221',
				description:
					'Longitude in decimal degrees, from -180 to 180, rounded to four decimals, e.g. 5.3221. The node cannot look up a place name, so give coordinates. Give Latitude with it.',
			},
			{
				displayName: 'Risk Matrix Colour',
				name: 'riskMatrixColor',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['weatherAlert'],
						operation: ['getAll'],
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
				description: 'The colour of the alert in the risk matrix, e.g. Red. Choose Any for every colour.',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const node = this.getNode();
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		// Set by a 403: the later items of this execution get its error and send no request (R-ER-12).
		let stopped: Error | undefined;
		// One requester for the whole execution, so the requests of all items share one spacing
		// (R-REQ-04).
		const send = (options: IHttpRequestOptions): Promise<IN8nHttpFullResponse> =>
			this.helpers.httpRequestWithAuthentication.call(
				this,
				credentialType,
				options,
			) as Promise<IN8nHttpFullResponse>;
		const request = createSpacedRequest(send);
		// The answer to each URL asked in this execution, whatever its status, so that a later item
		// with the same URL shares it and sends no request of its own (R-CA-14).
		const answers = new Map<string, MetResponse>();
		// The network failure of each URL asked in this execution, so that a later item with the same URL
		// sends no request either and gives the same error (R-CA-14, R-ER-11).
		const failures = new Map<string, { error: unknown }>();

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			if (stopped !== undefined) {
				returnData.push(errorItem(stopped, itemIndex));
				continue;
			}

			// The Contact is checked before every request (R-ID-07).
			const contact = await getContact(this);
			let resource = 'forecast';
			let output = 'simplified';
			// The names of Selected Fields, read only when that output is chosen (R-OUT-03).
			let names: string[] = [];
			// Whether the answer is a CAP file, as Weather Alert Get asks for one (R-AL-07).
			let capRequest = false;
			// Latitude and Longitude are read only by the resources that take them.
			const coordinatesOf = () =>
				prepareCoordinates(
					node,
					this.getNodeParameter('latitude', itemIndex) as string,
					this.getNodeParameter('longitude', itemIndex) as string,
				);

			let path = '';
			let simplify: (body: unknown) => IDataObject[];
			// The least time between two requests for this URL, from its product (R-CA-03 to R-CA-05).
			let minimumMs = 0;
			// The error raised by the checks of this item, if any. It is thrown after the try statement.
			let failed: { error: unknown } | undefined;
			// The values are read and checked before any request. A refused value gives an error item with
			// Continue On Fail, as an answer that fails does (R-ER-11, ROA-71).
			try {
				// The parameters that choose the request and the items are read inside the try statement, so an
				// expression that cannot be resolved gives an error item as the other refusals do (ROA-101).
				resource = String(this.getNodeParameter('resource', itemIndex, 'forecast'));
				output = String(this.getNodeParameter('output', itemIndex, 'simplified'));
				names = output === 'selectedFields' ? fieldNames(String(this.getNodeParameter('fields', itemIndex, ''))) : [];
				// The operation of Weather Alert, which decides whether the answer is a CAP file (R-AL-07).
				capRequest =
					resource === 'weatherAlert' &&
					String(this.getNodeParameter('operation', itemIndex, 'getAll')) === 'get';
				if (capRequest) {
					// Get asks for one CAP file (R-AL-07). Simplified output gives one item with its fields
					// and the whole XML (R-AL-08).
					// Get names no product minimum in R-CA-04 or R-CA-05, so its minimum stays zero (R-CA-03):
					// its next allowed time is Expires, with the five-minute floor only.
					path = capPath(this, node, itemIndex);
					simplify = (body) => {
						const item = readCap(body);
						return item === undefined ? [] : [item];
					};
				} else if (resource === 'weatherAlert') {
					// Weather Alert takes its filters as query values (R-AL-01). Simplified output gives one
					// item per alert, and an empty answer gives none (R-OUT-10).
					// Get Examples asks MET for its example alerts with the Language only (R-AL-10). Include
					// Geometry is not part of that request, so it only changes the items built from the answer.
					const alertOperation = String(this.getNodeParameter('operation', itemIndex, 'getAll'));
					const examples = alertOperation === 'getExamples';
					path = examples
						? alertExamplePath(node, textParameter(this, 'language', itemIndex, 'en').trim())
						: alertPath(this, node, itemIndex);
					minimumMs = alertMinimumMs;
					const includeGeometry = Boolean(this.getNodeParameter('includeGeometry', itemIndex, false));
					simplify = (body) => (body === '' ? [] : simplifyAlerts(body, includeGeometry));
				} else if (resource === 'airQuality') {
					// Air Quality takes a point with an area class, or a station alone, and an optional
					// variable filter (R-AQ-01). Latitude and Longitude are read only for a point.
					const locationType = String(this.getNodeParameter('locationType', itemIndex, 'coordinates'));
					let target: { latitude: string; longitude: string; areaClass: string } | { station: string };
					if (locationType === 'station') {
						target = { station: textParameter(this, 'station', itemIndex) };
					} else {
						const coordinates = coordinatesOf();
						target = {
							latitude: coordinates.latitude,
							longitude: coordinates.longitude,
							areaClass: airQualityAreaClassText(
								node,
								String(this.getNodeParameter('areaClass', itemIndex, 'grunnkrets')),
								itemIndex,
							),
						};
					}
					const variable = textParameter(this, 'variable', itemIndex);
					path = `/airqualityforecast/0.1/?${airQualityQuery(node, target, variable, itemIndex)}`;
					simplify = (body) => simplifyAirQuality(body);
				} else if (resource === 'tide') {
					// The Harbour is trimmed, lower-cased and sent percent-encoded as UTF-8 (R-TD-01).
					const harbour = prepareHarbour(node, textParameter(this, 'harbour', itemIndex));
					path = tidePath(harbour);
					simplify = (body) => readTideTable(body)?.items ?? [];
				} else if (resource === 'sunAndMoon') {
					const coordinates = coordinatesOf();
					// Date and Offset are checked before any request (R-SM-01, R-SM-02).
					// The operation values name the events (R-UI-01); the request path and items use sun or moon.
					const operation: SunMoonOperation =
						String(this.getNodeParameter('operation', itemIndex, 'getSunEvents')) === 'getMoonEvents'
							? 'moon'
							: 'sun';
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
				} else if (resource === 'oceanForecast') {
					// Ocean Forecast takes latitude and longitude only (R-OC-01). The rounded coordinates
					// are also the requested ones that a snapped item reports (R-OC-03).
					const coordinates = coordinatesOf();
					path = `/oceanforecast/2.0/complete?lat=${coordinates.latitude}&lon=${coordinates.longitude}`;
					simplify = (body) =>
						simplifyOcean(body, {
							latitude: Number(coordinates.latitude),
							longitude: Number(coordinates.longitude),
						});
				} else if (resource === 'nowcast') {
					// Nowcast has one product, complete, and takes the same optional altitude (R-NC-01).
					const coordinates = coordinatesOf();
					const altitude = prepareAltitude(node, this.getNodeParameter('altitude', itemIndex, '') as string);
					let query = `lat=${coordinates.latitude}&lon=${coordinates.longitude}`;
					if (altitude !== undefined) {
						query += `&altitude=${altitude}`;
					}
					path = `/nowcast/2.0/complete?${query}`;
					simplify = (body) => simplifyNowcast(body);
				} else if (resource === 'subseasonalForecast') {
					// Subseasonal Forecast takes the same optional altitude as Nowcast (R-SS-01).
					const coordinates = coordinatesOf();
					const altitude = prepareAltitude(node, this.getNodeParameter('altitude', itemIndex, '') as string);
					let query = `lat=${coordinates.latitude}&lon=${coordinates.longitude}`;
					if (altitude !== undefined) {
						query += `&altitude=${altitude}`;
					}
					path = `/subseasonal/1.0/complete?${query}`;
					simplify = (body) => simplifySubseasonal(body);
				} else if (resource === 'textForecast') {
					// Text Forecast takes no coordinates. Its file follows the Forecast Type, and the Language
					// for Coast and Sea (R-TX-01). Include Geometry adds each area's geometry (R-OUT-11).
					const forecastType = String(this.getNodeParameter('forecastType', itemIndex, 'landOverview'));
					const language =
						forecastType === 'coast' || forecastType === 'sea'
							? String(this.getNodeParameter('language', itemIndex, 'en'))
							: undefined;
					const includeGeometry = this.getNodeParameter('includeGeometry', itemIndex, false) === true;
					path = `/textforecast/3.0/${textForecastFile(forecastType, language)}.json`;
					simplify = (body) => simplifyTextForecast(body, { includeGeometry });
				} else {
					const coordinates = coordinatesOf();
					const detail = String(this.getNodeParameter('detail', itemIndex, 'compact'));
					// Detail is only compact or complete (R-FC-01). Any other text would change the path, so it is refused.
					if (detail !== 'compact' && detail !== 'complete') {
						throw new NodeOperationError(node, 'Detail must be Compact or Complete', { itemIndex });
					}
					const altitude = prepareAltitude(node, this.getNodeParameter('altitude', itemIndex, '') as string);
					let query = `lat=${coordinates.latitude}&lon=${coordinates.longitude}`;
					if (altitude !== undefined) {
						query += `&altitude=${altitude}`;
					}
					path = `/locationforecast/2.0/${detail}?${query}`;
					minimumMs = forecastMinimumMs(Number(coordinates.latitude), Number(coordinates.longitude));
					simplify = (body) => simplifyForecast(body);
				}
			} catch (error) {
				failed = { error };
			}
			if (failed !== undefined) {
				// With Continue On Fail off the error stops the node as it was raised (R-ER-11), so n8n
				// keeps its class, description and context. Only the error item is built from a refusal.
				if (!this.continueOnFail()) {
					throw failed.error;
				}
				returnData.push(errorItem(refusalOf(node, failed.error), itemIndex));
				continue;
			}

			// The URL, its product and the way its items are made, whether the answer is fresh or stored.
			const url = normalisedUrl(path);
			const product = productOf(resource);
			const itemsOf = (answer: Answer): INodeExecutionData[] => {
				// An answer with no body gives no items in any output, so Always Output Data can handle it
				// (R-OUT-10).
				if (answer.body === '') {
					return [];
				}
				// Simplified and Selected Fields output give one item per time step, event or record, each
				// with the source of the answer (R-FC-02, R-SM-03, R-OUT-06). Raw output keeps MET's body as
				// data.
				if (output !== 'raw') {
					// A point on land gets MET's answer with no time steps, which is an input error here
					// (R-OC-02), with or without Continue On Fail. Raw output keeps the answer as it is.
					if (resource === 'oceanForecast' && isInlandAnswer(answer.body)) {
						const error = oceanInlandError(node, itemIndex);
						if (!this.continueOnFail()) {
							throw error;
						}
						return [errorItem(error, itemIndex)];
					}
					// A Sun or Moon item holds the derived timeUtc, so its source names it, and an Ocean
					// Forecast item names the derived snapped (R-OUT-06).
					// Under Selected Fields the derived fields named are only those the item still holds.
					// A valid JSON body that lacks what the simplifier reads fails the item, as any other
					// failure does (R-ER-11, ROA-97). It gives one error item with Continue On Fail.
					let failed: { error: unknown } | undefined;
					try {
						return simplify(answer.body).map((item) => {
							const json = output === 'selectedFields' ? pickFields(item, names) : item;
							const itemSource = withStatusWarning(
								resource === 'sunAndMoon'
									? sunMoonItemSource(answer.source, json)
									: resource === 'oceanForecast'
										? oceanItemSource(answer.source, json)
										: answer.source,
								answer.statusCode,
							);
							return {
								json: { ...json, source: structuredClone(itemSource) },
								pairedItem: { item: itemIndex },
							};
						});
					} catch (error) {
						failed = { error };
					}
					if (failed !== undefined) {
						if (!this.continueOnFail()) {
							throw failed.error;
						}
						return [errorItem(refusalOf(node, failed.error), itemIndex)];
					}
					return [];
				}
				return [
					{
						json: {
							data: answer.body as IDataObject,
							source: withStatusWarning({ ...answer.source }, answer.statusCode),
						},
						pairedItem: { item: itemIndex },
					},
				];
			};

			// The stored entry of this URL, if the node has one (R-CA-01). A repeat before its next allowed
			// time is answered from the store, and no request is sent (R-CA-06).
			// The store of this node, and the entry of this URL with a copy of its body if it has one
			// (R-CA-01). Only one entry is copied, so the work of an item does not grow with the store.
			const staticData = this.getWorkflowStaticData('node') as Record<string, unknown>;
			const now = Date.now();
			const stored = storedEntry(staticData, url);
			const paused = pausedUntil(staticData);
			const pausedNow = paused !== undefined && now < paused;
			// A repeat before the next allowed time is answered from the stored body, and no request is
			// sent (R-CA-06). During a pause after a 429 every stored body is served (R-ER-13). A stored
			// CAP file is used whatever its Expires, as CAP files never change (R-CA-10).
			if (stored !== undefined && stored.body !== null && (capRequest || pausedNow || now < stored.nextAllowedAt)) {
				touchStored(staticData, url, now);
				returnData.push(...itemsOf(servedAnswer(stored, product)));
				continue;
			}

			// An item that shares its URL with an earlier item of this execution takes that item's answer,
			// whatever its status, and sends no request (R-CA-14).
			const earlier = answers.get(url);
			const reused = earlier !== undefined;
			let response: MetResponse;
			// A repeat after the next allowed time asks again with If-Modified-Since, equal to the stored
			// Last-Modified (R-CA-07). A 203 is never sent one, as its version does not support it (R-CA-09).
			let conditional: string | undefined;
			// A pause after a 429 refuses every item that the store does not serve, the same URL as an
			// earlier item of this execution included, each with the time it is allowed again (R-ER-13,
			// R-ER-11). It is checked before the answers of this execution, as a later execution would.
			if (pausedNow && paused !== undefined) {
				const refusal = new NodeOperationError(
					node,
					`Requests to MET Norway are paused until ${allowedAtText(paused)}`,
					{ itemIndex },
				);
				if (!this.continueOnFail()) {
					throw refusal;
				}
				returnData.push(errorItem(refusal, itemIndex));
				continue;
			}
			const earlierFailure = failures.get(url);
			if (earlierFailure !== undefined) {
				// A URL whose request failed on the network sends no request again in this execution (R-CA-14).
				if (!this.continueOnFail()) {
					throw earlierFailure.error;
				}
				returnData.push(errorItem(refusalOf(node, earlierFailure.error), itemIndex));
				continue;
			}
			if (earlier !== undefined) {
				response = earlier;
			} else {
				// A URL whose timing has not passed is refused with the time it is allowed again (R-CA-06).
				// The time is rounded up.
				const refusal =
					stored !== undefined && now < stored.nextAllowedAt
						? new NodeOperationError(
								node,
								`MET Norway allows this request again at ${allowedAtText(stored.nextAllowedAt)}`,
								{ itemIndex },
							)
						: undefined;
				if (refusal !== undefined) {
					if (!this.continueOnFail()) {
						throw refusal;
					}
					returnData.push(errorItem(refusal, itemIndex));
					continue;
				}
				conditional =
					stored !== undefined && stored.body !== null && stored.status !== 203 && stored.lastModified !== null
						? stored.lastModified
						: undefined;
				// Every answer but Tide's and Weather Alert Get's (CAP XML) is JSON, so its body is read as JSON (ROA-78).
				const expectJson = resource !== 'tide' && !capRequest;
				// A body with an unsupported Content-Encoding is an answer with a status, so it gets the
				// status handling below, as any answer does (ROA-97). A network failure is not one.
				let fetched: { response: MetResponse } | { failure: unknown };
				try {
					fetched = { response: await request(path, contact, conditional, expectJson) };
				} catch (error) {
					fetched =
						error instanceof UnsupportedEncodingError
							? {
									response: {
										statusCode: error.statusCode,
										headers: error.headers,
										body: '',
										receivedAt: error.receivedAt,
										undecodable: error,
									},
								}
							: { failure: error };
				}
				if ('failure' in fetched) {
					// A request that fails on the network gives an error item with Continue On Fail, and its URL is
					// not asked again in this execution (ROA-101). Nothing is stored, as no answer came.
					failures.set(url, { error: fetched.failure });
					if (!this.continueOnFail()) {
						throw fetched.failure;
					}
					returnData.push(errorItem(refusalOf(node, fetched.failure), itemIndex));
					continue;
				}
				response = fetched.response;
				// The answer is kept for the items of this execution that share the URL, whatever its status (R-CA-14).
				answers.set(url, response);
				// MET's overload signals: a 429 pauses every request of the node (R-ER-13), and a 502, 503 or
				// 504 holds back this URL (R-ER-14). A 403 sets nothing (R-ER-15).
				if (response.statusCode === 429) {
					pauseRequests(staticData, response.receivedAt + pauseMs);
				}
				if ([502, 503, 504].includes(response.statusCode)) {
					holdUrl(staticData, url, {
						until: response.receivedAt + holdMs,
						now: response.receivedAt,
						status: response.statusCode,
					});
				}
			}

			// A body with an unsupported Content-Encoding fails the item before its status is read, as it
			// did before (ROA-97). A 403 that stops the later items stops them here too (R-ER-12).
			if (response.undecodable !== undefined) {
				const error = response.undecodable;
				if (stopsLaterItems(response.statusCode)) {
					stopped = error;
				}
				if (!this.continueOnFail()) {
					throw error;
				}
				returnData.push(errorItem(error, itemIndex));
				continue;
			}

			// A redirect that was not followed, or an HTML page given as a success, is not MET's data
			// (R-REQ-06, R-ER-08). A failing status with an HTML body is still a status error.
			if (response.redirectRefused === true || (htmlStatuses.includes(response.statusCode) && response.html === true)) {
				const error = unrecognisedPathError(node, itemIndex);
				if (!this.continueOnFail()) {
					throw error;
				}
				returnData.push(errorItem(error, itemIndex));
				continue;
			}

			// MET answered 304 to a conditional request: the stored body is kept, its timing is taken from
			// the 304, and the body is returned as from the store (R-CA-08).
			if (stored !== undefined && conditional !== undefined && response.statusCode === 304) {
				const revalidated = revalidatedEntry(stored, {
					headers: response.headers,
					receivedAt: response.receivedAt,
					minimumMs,
				});
				storeResponse(this.getWorkflowStaticData('node') as Record<string, unknown>, revalidated);
				returnData.push(...itemsOf(servedAnswer(revalidated, product)));
				continue;
			}

			if (!bodyStatuses.includes(response.statusCode)) {
				const area =
					resource === 'sunAndMoon'
						? { resource: 'Sun and Moon' }
						: resource === 'airQuality'
							? { resource: 'Air Quality', coverage: airQualityCoverage }
						: resource === 'nowcast'
							? { resource: 'Nowcast', coverage: nowcastCoverage }
							: resource === 'subseasonalForecast'
								? { resource: 'Subseasonal Forecast', coverage: subseasonalCoverage }
								: resource === 'oceanForecast'
								? { resource: 'Ocean Forecast', coverage: oceanCoverage }
								: resource === 'tide'
									? { resource: 'Tide' }
									: resource === 'weatherAlert'
										? { resource: 'Weather Alert' }
									: resource === 'textForecast'
										? { resource: 'Text Forecast' }
										: { resource: 'Forecast' };
				// Air Quality answers a point outside Norway with its own JSON 400 (R-AQ-05).
				const error =
					(resource === 'airQuality' ? airQualityAreaError(node, response, itemIndex) : undefined) ??
					statusError(node, response, { ...area, itemIndex });
				if (stopsLaterItems(response.statusCode)) {
					stopped = error;
				}
				if (!this.continueOnFail()) {
					throw error;
				}
				returnData.push(errorItem(error, itemIndex));
				continue;
			}

			// A 200 or 203 body that is cut off or is not JSON is unreadable (R-ER-09).
			if (response.unreadable === true) {
				const error = unreadableResponseError(node, itemIndex);
				if (!this.continueOnFail()) {
					throw error;
				}
				returnData.push(errorItem(error, itemIndex));
				continue;
			}

			// A CAP answer with a body that has no alert element is unreadable, in both outputs (R-ER-09).
			// An empty body gives no items, as any empty answer does (R-OUT-10).
			if (capRequest && response.body !== '' && readCap(response.body) === undefined) {
				const error = unreadableResponseError(node, itemIndex);
				if (!this.continueOnFail()) {
					throw error;
				}
				returnData.push(errorItem(error, itemIndex));
				continue;
			}

			// A Tide body that cannot be read is an error in both outputs, never numbers from the wrong
			// columns (R-TD-05, R-ER-09). An empty body holds no table and gives no items instead (R-OUT-10).
			if (resource === 'tide' && response.body !== '' && readTideTable(response.body) === undefined) {
				const error = unreadableError(node, itemIndex);
				if (!this.continueOnFail()) {
					throw error;
				}
				returnData.push(errorItem(error, itemIndex));
				continue;
			}

			// The answer is recorded in the store of this node, under its normalised URL, before the
			// items are made (R-CA-01, R-CA-11). Only an answer that has passed the checks above gets here.
			// A 204 has no body and replaces nothing: the stored entry of its URL is left as it was, with its
			// body, status and Last-Modified (R-CA-11, R-CA-07). A CAP file is stored only as a 200 or 203
			// with a body, so an empty answer is never reused (R-CA-11).
			// A 204 sets the next allowed time of its URL and nothing else (ROA-89), so the URL is not asked
			// again before the time R-CA-03 gives it.
			if (response.statusCode === 204 && !reused) {
				noContentAnswer(this.getWorkflowStaticData('node') as Record<string, unknown>, url, {
					headers: response.headers,
					receivedAt: response.receivedAt,
					minimumMs,
				});
			}
			const storable =
				response.statusCode !== 204 &&
				(!capRequest || ((response.statusCode === 200 || response.statusCode === 203) && response.body !== ''));
			if (storable && !reused) {
				storeResponse(
					this.getWorkflowStaticData('node') as Record<string, unknown>,
					entryFor({
						url,
						body: response.body,
						status: response.statusCode,
						headers: response.headers,
						receivedAt: response.receivedAt,
						minimumMs,
					}),
				);
			}

			// The source of an item is built from the answer as it was received (R-OUT-04). An Ocean
			// Forecast item gets the same source as the Forecast items (R-OUT-04), and so does a Tide
			// item, with the product tidalwater/1.1. Weather Alert and Nowcast items name their products
			// metalerts/2.0 and nowcast/2.0 (ROA-69). Sun and Moon items name sunrise/3.0 (ROA-70).
			returnData.push(
				...itemsOf({
					statusCode: response.statusCode,
					body: response.body,
					source:
						product === undefined
							? creditSource
							: buildSource({
									receivedAt: response.receivedAt,
									headers: response.headers,
									product,
								}),
				}),
			);
		}

		return [returnData];
	}
}
