// The MET Norway Weather Alert Trigger. It polls Weather Alert's current.json with the filters of
// Get Many and emits the alerts whose id it has not seen (R-TR-01 to R-TR-04). Each feed URL has its
// own store entry and its own ids (R-TR-05), so a change of settings does not carry state across.
// It sends no request within 10 minutes of the last one (R-TR-02), nor before the next allowed
// time of the feed URL, and it forgets an id 7 days after it was last in its feed (R-TR-03).

import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import type {
	IDataObject,
	IHttpRequestOptions,
	INode,
	IN8nHttpFullResponse,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { alertCurrentPath, alertExamplePath, alertsProduct, simplifyAlerts } from '../MetNorwayWeather/alerts';
import { buildSource, withStatusWarning } from '../MetNorwayWeather/source';
import { credentialType, getContact } from '../MetNorwayWeather/credential';
import { statusError, unreadableResponseError, unrecognisedPathError } from '../MetNorwayWeather/errors';
import { createSpacedRequest, UnsupportedEncodingError, type MetResponse } from '../MetNorwayWeather/transport';
import {
	alertMinimumMs,
	allowedAtText,
	entryFor,
	holdMs,
	holdUrl,
	noContentAnswer,
	normalisedUrl,
	pauseMs,
	pauseRequests,
	pausedUntil,
	revalidatedEntry,
	storedEntries,
	storeResponse,
	touchStored,
	type StoredResponse,
} from '../MetNorwayWeather/store';

// An id is forgotten once it has been absent from the feed for this long (R-TR-03).
const forgetAfterMs = 7 * 24 * 60 * 60 * 1000;

// The static data of the trigger. lastRequestAt is the time of its last request, one for the whole
// trigger (R-TR-02). seenByUrl holds, for each normalised feed URL, the ids seen in that feed with
// the time each was last in it (R-TR-03, R-TR-04). Absent entries mean no poll of that URL has
// stored anything yet. fullAnswerIdsByUrl holds, for each normalised feed URL, the ids of the list of
// alerts in its last full answer, the answer stored for it (ROA-81). A 304 moves the times of those
// ids only. The feed answers are kept in the store under `responses` (R-TR-05, R-CA-01),
// which is read and written by the store functions. Keys of versions before ROA-79 are dropped.
interface TriggerStaticData {
	lastRequestAt?: number;
	seenByUrl?: Record<string, Record<string, number>>;
	fullAnswerIdsByUrl?: Record<string, string[]>;
	[key: string]: unknown;
}

function hasOwn(object: Record<string, unknown>, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

// The ids of the alerts in a stored body, or none when the body has no list of alerts (ROA-81).
function idsOfBody(body: unknown): string[] {
	if (body === null || body === undefined) {
		return [];
	}
	try {
		return simplifyAlerts(body, false).map((alert) => String(alert.id));
	} catch {
		return [];
	}
}

export class MetNorwayWeatherAlertTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'MET Norway Weather Alert Trigger',
		name: 'metNorwayWeatherAlertTrigger',
		icon: {
			light: 'file:metNorwayWeatherAlertTrigger.light.svg',
			dark: 'file:metNorwayWeatherAlertTrigger.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: 'Weather Alert',
		description: 'Starts a workflow when MET Norway issues a new weather alert',
		defaults: {
			name: 'MET Norway Weather Alert Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		polling: true,
		credentials: [
			{
				name: credentialType,
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Language',
				name: 'language',
				type: 'options',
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
				default: '',
				placeholder: 'e.g. gale',
				description: 'The event name MET gives the alert, such as gale. Leave empty for every event.',
			},
			{
				displayName: 'Incident Name',
				name: 'incidentName',
				type: 'string',
				default: '',
				placeholder: 'e.g. storm1',
				description: 'The incident name MET gives the alert. Leave empty for every incident.',
			},
			{
				displayName: 'Geographic Domain',
				name: 'geographicDomain',
				type: 'options',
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
				default: '',
				placeholder: 'e.g. 46',
				description:
					'The county code, one or two digits, e.g. 3 or 46. One digit is sent with a leading zero, so 3 goes out as 03. A county code MET does not know gives no alerts rather than a refusal.',
			},
			{
				displayName: 'Latitude',
				name: 'latitude',
				type: 'string',
				default: '',
				placeholder: 'e.g. 60.3913',
				description:
					'Latitude in decimal degrees, from -90 to 90, rounded to four decimals. Give Longitude with it.',
			},
			{
				displayName: 'Longitude',
				name: 'longitude',
				type: 'string',
				default: '',
				placeholder: 'e.g. 5.3221',
				description:
					'Longitude in decimal degrees, from -180 to 180, rounded to four decimals. Give Latitude with it.',
			},
			{
				displayName: 'Risk Matrix Colour',
				name: 'riskMatrixColor',
				type: 'options',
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
				description: 'The colour of the alert in the risk matrix. Choose Any for every colour.',
			},
			{
				displayName: 'Include Geometry',
				name: 'includeGeometry',
				type: 'boolean',
				default: false,
				description: 'Whether to add the geometry of each alert to its item. Geometries are large.',
			},
			{
				displayName: 'Include Alerts Active at Start',
				name: 'includeAlertsActiveAtStart',
				type: 'boolean',
				default: false,
				description:
					'Whether the first poll after activation emits the alerts already in force. Off, the first poll only remembers them.',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const staticData = this.getWorkflowStaticData('node') as TriggerStaticData;
		const now = Date.now();
		const node = this.getNode();
		const text = (name: string, fallback = ''): string => {
			const value = this.getNodeParameter(name, fallback);
			return String(value === null || value === undefined ? fallback : value).trim();
		};
		const includeGeometry = this.getNodeParameter('includeGeometry', false) === true;
		const send: Send = (options) =>
			this.helpers.httpRequestWithAuthentication.call(
				this,
				credentialType,
				options,
			) as Promise<IN8nHttpFullResponse>;

		// A manual run (the editor's test) shows one example alert as a sample. It does not move the
		// request time or the stored ids of the feed (R-TR-07), and it follows the store rules (R-TR-08).
		if (this.getMode() === 'manual') {
			const sample = await manualSample(this, node, text('language', 'en'), send, staticData, now, includeGeometry);
			return sample === undefined ? null : [this.helpers.returnJsonArray([sample])];
		}

		// During a pause after a 429 no request is sent (R-ER-13), and nothing is emitted.
		const paused = pausedUntil(staticData);
		if (paused !== undefined && now < paused) {
			return null;
		}

		// At most one request in 10 minutes, counting failed requests too (R-TR-02). A clock that
		// has gone back does not block polling.
		if (staticData.lastRequestAt !== undefined) {
			const elapsed = now - staticData.lastRequestAt;
			if (elapsed >= 0 && elapsed < alertMinimumMs) {
				return null;
			}
		}

		const path = alertCurrentPath(node, text);
		const url = normalisedUrl(path);
		const includeActive = this.getNodeParameter('includeAlertsActiveAtStart', false) === true;

		// Keys of the versions before ROA-79 held one Last-Modified and one set of ids for every feed
		// URL. They are dropped, and the ids of each URL are stored again from its next poll.
		delete staticData.feedLastModified;
		delete staticData.seenAlerts;

		// The feed URL's entry in the store (R-CA-01). Before its next allowed time the URL is not asked
		// again, and nothing is sent (R-CA-03).
		const stored = storedEntries(staticData).find((entry) => entry.url === url);
		if (stored !== undefined && now < stored.nextAllowedAt) {
			return null;
		}
		// After an answer with a Last-Modified the same URL is asked again with that value (R-CA-07).
		// A URL stored with status 203 is asked without it (R-CA-09).
		const conditional =
			stored !== undefined && stored.status !== 203 && stored.lastModified !== null
				? stored.lastModified
				: undefined;

		const contact = await getContact(this);
		const request = createSpacedRequest(send);

		// Stored before the request, so that a failed request also starts the 10 minutes (R-TR-02).
		staticData.lastRequestAt = now;
		const response = await answerOf(request, path, contact, conditional);
		recordOverload(staticData, url, response);
		throwForUndecodable(response);

		// 304: the feed has not changed since the stored answer, so nothing is new. Only the ids of
		// that answer, the last full answer of the URL, are still in force; they count as seen now.
		// Other ids that were missing from it keep the time they were last present (ROA-81, which
		// narrows docs/decisions/ROA-34.md section 2).
		if (response.statusCode === 304 && conditional !== undefined && stored !== undefined) {
			const lastFullIds =
				staticData.fullAnswerIdsByUrl?.[url] ??
				// Static data from before ROA-81 has no list; the stored body is the last full answer
				// while it is kept.
				idsOfBody(stored.body);
			storeResponse(
				staticData,
				revalidatedEntry(stored, {
					headers: response.headers,
					receivedAt: response.receivedAt,
					minimumMs: alertMinimumMs,
				}),
			);
			const seenHere = staticData.seenByUrl?.[url];
			if (seenHere !== undefined) {
				for (const id of lastFullIds) {
					if (hasOwn(seenHere, id)) {
						seenHere[id] = now;
					}
				}
			}
			return null;
		}
		throwForRefusedAnswer(node, response);
		if (![200, 203, 204].includes(response.statusCode)) {
			throw statusError(node, response, { resource: 'Weather Alert' });
		}
		if (response.unreadable === true) {
			throw unreadableResponseError(node);
		}
		// A 204 holds no list of alerts. It sets the next allowed time of the URL and nothing else, so the
		// stored entry and the stored ids stay as they were (ROA-89). A 200 or 203 with an empty body is
		// not stored either, and nothing is emitted (R-ER-07, R-OUT-10, R-CA-11).
		if (response.statusCode === 204) {
			noContentAnswer(staticData, url, {
				headers: response.headers,
				receivedAt: response.receivedAt,
				minimumMs: alertMinimumMs,
			});
			return null;
		}
		if (response.body === '') {
			return null;
		}
		storeResponse(
			staticData,
			entryFor({
				url,
				body: response.body,
				status: response.statusCode,
				headers: response.headers,
				receivedAt: response.receivedAt,
				minimumMs: alertMinimumMs,
			}),
		);

		// The stored answer is now this body. Until its list of alerts is read, the URL has no full-answer
		// ids, so a body with no list (such as {}) leaves none for a 304 to move (ROA-81).
		staticData.fullAnswerIdsByUrl = { ...staticData.fullAnswerIdsByUrl, [url]: [] };
		const alerts = simplifyAlerts(response.body, includeGeometry);
		staticData.fullAnswerIdsByUrl = {
			...staticData.fullAnswerIdsByUrl,
			[url]: alerts.map((alert) => String(alert.id)),
		};

		// The first poll of this URL stores the ids it finds. Later polls emit those not stored for
		// this URL (R-TR-03, R-TR-04).
		const byUrl = staticData.seenByUrl ?? {};
		const firstPoll = byUrl[url] === undefined;
		const seen = byUrl[url] ?? {};
		for (const id of Object.keys(seen)) {
			if (now - (seen[id] as number) >= forgetAfterMs) {
				delete seen[id];
			}
		}
		const fresh = alerts.filter((alert) => !hasOwn(seen, String(alert.id)));
		for (const alert of alerts) {
			seen[String(alert.id)] = now;
		}
		byUrl[url] = seen;
		staticData.seenByUrl = byUrl;

		const emitted = firstPoll ? (includeActive ? alerts : []) : fresh;
		if (emitted.length === 0) {
			return null;
		}
		// Each emitted item carries the source of this answer (R-OUT-04, R-OUT-05), with the warning
		// of a 203 (R-ER-10), as the items of Weather Alert Get Many do.
		const source = withStatusWarning(
			buildSource({
				receivedAt: response.receivedAt,
				headers: response.headers,
				product: alertsProduct,
			}),
			response.statusCode,
		);
		return [
			this.helpers.returnJsonArray(
				emitted.map((alert) => ({ ...alert, source: structuredClone(source) }) as IDataObject),
			),
		];
	}
}

/**
 * Records what MET's overload signals ask for (R-ER-13, R-ER-14): a 429 pauses every request of the
 * trigger for 10 minutes, and a 502, 503 or 504 holds back the URL for at least a minute. Both count
 * from the receipt of the answer. A 403 sets nothing (R-ER-15).
 */
function recordOverload(staticData: TriggerStaticData, url: string, response: MetResponse): void {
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

// The request function of a poll: one request, with the optional If-Modified-Since value.
type Send = (options: IHttpRequestOptions) => Promise<IN8nHttpFullResponse>;
type Request = ReturnType<typeof createSpacedRequest>;

/**
 * The answer to one request. An answer whose body has a Content-Encoding the node does not decode
 * is still an answer with a status (ROA-99, as ROA-97 gives the Weather node): it is returned with
 * that status and the error it raised, so that the overload signals are recorded for it before the
 * error is thrown (R-ER-13, R-ER-14).
 */
async function answerOf(
	request: Request,
	path: string,
	contact: string,
	conditional: string | undefined,
): Promise<MetResponse> {
	return request(path, contact, conditional, true).catch((error: unknown) => {
		// Any other failure of the request is passed on as it was raised.
		if (!(error instanceof UnsupportedEncodingError)) {
			return Promise.reject(error);
		}
		return {
			statusCode: error.statusCode,
			headers: error.headers,
			body: '',
			receivedAt: error.receivedAt,
			undecodable: error,
		};
	});
}

// Throws the error of an answer that could not be decoded, once its overload signals are recorded.
function throwForUndecodable(response: MetResponse): void {
	if (response.undecodable !== undefined) {
		throw response.undecodable;
	}
}

// Statuses whose HTML page is given as a success (R-ER-08). A failing status with an HTML body is
// reported by its status instead.
const htmlSuccessStatuses = [200, 203, 204];

/**
 * Throws the input error for a redirect the node does not follow, or an HTML page given as a
 * success (R-ER-08). Nothing is stored for such an answer, by a poll or by a manual run (R-TR-06,
 * R-CA-11).
 */
function throwForRefusedAnswer(node: INode, response: MetResponse): void {
	if (
		response.redirectRefused === true ||
		(htmlSuccessStatuses.includes(response.statusCode) && response.html === true)
	) {
		throw unrecognisedPathError(node);
	}
}

/**
 * The first example alert of MET's example.json, as a sample item (R-TR-07). The answer is kept in
 * the store of the node under its normalised URL, and a repeat before the next allowed time is
 * answered from the store with no request (R-TR-08, R-CA-05). Gives undefined when there is no
 * alert to show. The returned item has `sample` true and a `source` as Weather Alert items have.
 */
async function manualSample(
	context: IPollFunctions,
	node: INode,
	language: string,
	send: Send,
	staticData: TriggerStaticData,
	now: number,
	includeGeometry: boolean,
): Promise<IDataObject | undefined> {
	const path = alertExamplePath(node, language);
	const url = normalisedUrl(path);
	const stored = storedEntries(staticData).find((entry) => entry.url === url);
	const hasStoredBody = stored !== undefined && stored.body !== null && stored.body !== undefined;
	const paused = pausedUntil(staticData);
	const pausedNow = paused !== undefined && now < paused;

	let entry: StoredResponse;
	let fromStore: boolean;
	// During a pause (R-ER-13) or before the next allowed time (R-CA-06, R-CA-13) no request is sent.
	// The stored sample is returned when there is one; otherwise the run is refused with the time.
	if (stored !== undefined && hasStoredBody && (pausedNow || now < stored.nextAllowedAt)) {
		// The served body counts as used now (R-CA-12, R-TR-08); nothing else of the entry changes.
		touchStored(staticData, url, now);
		entry = stored;
		fromStore = true;
	} else if (pausedNow && paused !== undefined) {
		throw new NodeOperationError(node, `Requests to MET Norway are paused until ${allowedAtText(paused)}`);
	} else if (stored !== undefined && now < stored.nextAllowedAt) {
		throw new NodeOperationError(
			node,
			`MET Norway allows this request again at ${allowedAtText(stored.nextAllowedAt)}`,
		);
	} else {
		// Only an entry that still holds its body can answer a 304 (R-CA-07, R-CA-08). Without a body the
		// request is sent in full, so MET answers with the example and the body is stored again.
		const conditional =
			stored !== undefined && hasStoredBody && stored.status !== 203 && stored.lastModified !== null
				? stored.lastModified
				: undefined;
		const contact = await getContact(context);
		const request = createSpacedRequest(send);
		const response = await answerOf(request, path, contact, conditional);
		recordOverload(staticData, url, response);
		throwForUndecodable(response);
		if (stored !== undefined && conditional !== undefined && response.statusCode === 304) {
			entry = revalidatedEntry(stored, {
				headers: response.headers,
				receivedAt: response.receivedAt,
				minimumMs: alertMinimumMs,
			});
			fromStore = true;
		} else {
			throwForRefusedAnswer(node, response);
			if (![200, 203, 204].includes(response.statusCode)) {
				throw statusError(node, response, { resource: 'Weather Alert' });
			}
			if (response.unreadable === true) {
				throw unreadableResponseError(node);
			}
			// A 204 holds no list of alerts: it sets the next allowed time of the URL and returns nothing (ROA-89,
			// R-TR-08). An empty body holds none either, and nothing is stored (R-ER-07, R-OUT-10, R-CA-11).
			if (response.statusCode === 204) {
				noContentAnswer(staticData as unknown as Record<string, unknown>, url, {
					headers: response.headers,
					receivedAt: response.receivedAt,
					minimumMs: alertMinimumMs,
				});
				return undefined;
			}
			if (response.body === '') {
				return undefined;
			}
			entry = entryFor({
				url,
				body: response.body,
				status: response.statusCode,
				headers: response.headers,
				receivedAt: response.receivedAt,
				minimumMs: alertMinimumMs,
			});
			fromStore = false;
		}
		storeResponse(staticData as unknown as Record<string, unknown>, entry);
	}

	const alerts = entry.body === '' ? [] : simplifyAlerts(entry.body, includeGeometry);
	const first = alerts[0];
	if (first === undefined) {
		return undefined;
	}
	return {
		...first,
		sample: true,
		source: withStatusWarning(
			buildSource({
				receivedAt: entry.fetchedAt,
				headers: { expires: entry.expires, 'last-modified': entry.lastModified },
				product: alertsProduct,
				fromStore,
				revalidatedAt: entry.revalidatedAt,
			}),
			entry.status,
		) as IDataObject,
	};
}
