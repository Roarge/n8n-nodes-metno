// Test support for the ROA-107 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. The MET Norway Weather node runs through the harness of the ROA-102
// acceptance tests. The MET Norway Weather Alert Trigger runs here through its poll method, in
// trigger mode for a poll and in manual mode for a manual run, with empty static data. A parameter
// given by an expression is read as its text, as it is. Nothing here reaches the network.

import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, type NodeProperty } from '../ROA-11/package-loader.mts';
import { loadAlertTrigger, triggerDisplayName } from '../ROA-33/trigger-loader.mts';
import { contact, isObject, Parameters, recordedAnswer as triggerAnswer, requestUrl, response } from '../ROA-34/harness.mts';
import type { Setting } from '../ROA-102/harness.mts';

export {
	expectErrorItemFirst,
	expectOnlySecondRequest,
	expectRefused,
	expectRemainingSimplified,
	parseInput,
	recordedAnswer,
	runNode,
	type Answer,
	type RunResult,
	type Setting,
} from '../ROA-102/harness.mts';

export const marineFixture = 'test/fixtures/metalerts/ma-current-en-marine.json';
export const exampleFixture = 'test/fixtures/metalerts/ma-example-en.json';
export const currentFixture = 'test/fixtures/metalerts/ma-current-en.json';

// The trigger

export type Mode = 'trigger' | 'manual';

export interface TriggerSetup {
	/** The settings, as Language "en" and Geographic Domain given by an expression as "sea". */
	settings: Setting[];
	/** Include Alerts Active at Start, when the scenario sets it. */
	includeActive?: boolean;
	/** The recorded file every request is answered with. */
	answerFile: string;
}

export interface TriggerRun {
	mode: Mode;
	/** The URL of each request, in the order sent. */
	sent: string[];
	output?: unknown;
	failure?: unknown;
}

/**
 * Runs poll once, with empty static data, in trigger mode (getActivationMode activate) for a poll
 * and in manual mode (getActivationMode manual) for a manual run. Every request gets the recording.
 */
export async function runTrigger(setup: TriggerSetup, mode: Mode): Promise<TriggerRun> {
	vi.useRealTimers();
	const trigger = await loadAlertTrigger();
	const credential = await loadWeatherCredential();
	const properties = trigger.instance.description.properties;
	expect(Array.isArray(properties), 'the trigger description has no properties list').toBe(true);
	expect(typeof trigger.instance.poll, 'the trigger has a poll method').toBe('function');

	const parameters = new Parameters(properties as NodeProperty[]);
	const expressions: Record<string, string> = {};
	for (const setting of setup.settings) {
		if (setting.expression) {
			const { property, collection } = parameters.find(setting.displayName);
			expect(collection, `${setting.displayName} is a parameter of the trigger itself`).toBeUndefined();
			expressions[String(property.name)] = setting.value;
		} else {
			parameters.set(setting.displayName, setting.value);
		}
	}
	if (setup.includeActive !== undefined) {
		parameters.set('Include Alerts Active at Start', setup.includeActive);
	}

	const version = trigger.instance.description.version;
	const inode: INode = {
		id: 'roa-107-trigger',
		name: triggerDisplayName,
		type: `n8n-nodes-metno.${String(trigger.instance.description.name)}`,
		typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
		position: [0, 0],
		parameters: { ...parameters.all(), ...expressions } as INode['parameters'],
	};

	const answer = triggerAnswer(setup.answerFile);
	const result: TriggerRun = { mode, sent: [] };
	const send = async (options: unknown): Promise<unknown> => {
		result.sent.push(requestUrl(isObject(options) ? options : {}));
		return response(answer);
	};
	const staticData: Record<string, Record<string, unknown>> = {};

	const context = {
		getNode: () => inode,
		getNodeParameter: (name: string, ...rest: unknown[]) =>
			Object.prototype.hasOwnProperty.call(expressions, name) ? expressions[name] : parameters.get(name, rest),
		getCredentials: async (type: string) => {
			if (type !== credential.name) {
				throw new NodeOperationError(inode, `Node does not have any credentials set for ${type}`);
			}
			return { [credential.contactField]: contact };
		},
		getWorkflowStaticData: (type: string) => {
			staticData[type] ??= {};
			return staticData[type];
		},
		getMode: () => mode,
		getActivationMode: () => (mode === 'manual' ? 'manual' : 'activate'),
		getTimezone: () => 'UTC',
		logger: { debug() {}, info() {}, warn() {}, error() {} },
		helpers: {
			httpRequest: async (options: unknown) => send(options),
			httpRequestWithAuthentication: async (_type: string, options: unknown) => send(options),
			returnJsonArray: (data: unknown) =>
				(Array.isArray(data) ? data : [data]).map((entry) =>
					entry !== null && typeof entry === 'object' && 'json' in entry ? entry : { json: entry },
				),
		},
	};

	try {
		result.output = await (trigger.instance.poll as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		result.failure = failure;
	}
	return result;
}

/** The trigger sent no request and poll raised a NodeOperationError that is not a NodeApiError. */
export function expectTriggerRefused(run: TriggerRun, label: string): void {
	expect(run.sent, `${label}: requests sent`).toStrictEqual([]);
	expectTriggerInputError(run, label);
}

/** poll raised a NodeOperationError that is not a NodeApiError. */
export function expectTriggerInputError(run: TriggerRun, label: string): void {
	expect(run.failure, `${label}: poll raised an input error`).toBeInstanceOf(NodeOperationError);
	expect(run.failure instanceof NodeApiError, `${label}: the error is no API error`).toBe(false);
}

// The rows of the scenarios, as the issue gives them.

export interface RefusalRow {
	operation: string;
	input: string;
	answer: string;
}

/** Criterion 1. */
export const domainRows: RefusalRow[] = ['sea', 'land,marine'].map((domain) => ({
	operation: 'Get Many',
	input: `Language "en" and Geographic Domain given by an expression as "${domain}"`,
	answer: marineFixture,
}));

/** Criterion 2. */
export const exampleLanguageRows: RefusalRow[] = ['de', 'sv'].map((language) => ({
	operation: 'Get Examples',
	input: `Language given by an expression as "${language}"`,
	answer: exampleFixture,
}));

export interface ContinueRow {
	operation: string;
	refused: string;
	good: string;
	answer: string;
}

/** Criterion 3. */
export const continueRows: ContinueRow[] = [
	{
		operation: 'Get Many',
		refused: 'Language "en" and Geographic Domain given by an expression as "sea"',
		good: 'Language "en" and Geographic Domain "marine"',
		answer: marineFixture,
	},
	{
		operation: 'Get Examples',
		refused: 'Language given by an expression as "de"',
		good: 'Language "en"',
		answer: exampleFixture,
	},
];

/** Criterion 4: the settings of each row, with Include Alerts Active at Start off. */
export const pollRows: string[] = [
	'Language given by an expression as "de"',
	'Language "en" and Geographic Domain given by an expression as "sea"',
];

/** Criterion 5: the settings of the manual run. */
export const manualSettings = 'Language given by an expression as "de"';
