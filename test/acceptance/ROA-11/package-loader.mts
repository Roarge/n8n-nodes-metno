// Finds the MET Norway Weather node and the MET Norway Weather API credential the way n8n finds
// them: from the n8n section of package.json. Used by forecast.steps.mts and package.test.mts.
// The modules are loaded with a dynamic import, so a missing node fails the tests that need it
// and not the loading of this file.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect } from 'vitest';

export const nodeDisplayName = 'MET Norway Weather';
export const credentialDisplayName = 'MET Norway Weather API';

export interface NodeProperty {
	displayName?: unknown;
	name?: unknown;
	type?: unknown;
	default?: unknown;
	noDataExpression?: unknown;
	displayOptions?: { show?: Record<string, unknown>; hide?: Record<string, unknown> };
	options?: unknown;
}

export interface LoadedNode {
	/** The source file, relative to the top of the repository. */
	file: string;
	instance: {
		description: { displayName?: unknown; name?: unknown; version?: unknown; properties?: unknown };
		execute?: unknown;
	};
}

export interface LoadedCredential {
	name: string;
	contactField: string;
}

export function repoFile(relative: string): string {
	return fileURLToPath(new URL(`../../../${relative}`, import.meta.url));
}

export function readPackageJson(): Record<string, unknown> {
	return JSON.parse(readFileSync(repoFile('package.json'), 'utf8')) as Record<string, unknown>;
}

function n8nSection(): Record<string, unknown> {
	const section = readPackageJson().n8n;
	expect(section !== null && typeof section === 'object', 'package.json has no n8n section').toBe(true);
	return section as Record<string, unknown>;
}

async function loadClass(file: string, className: string): Promise<unknown> {
	expect(existsSync(repoFile(file)), `${file} does not exist`).toBe(true);
	const loaded = (await import(/* @vite-ignore */ pathToFileURL(repoFile(file)).href)) as Record<string, unknown>;
	const Type = loaded[className];
	expect(typeof Type, `${file} exports no class ${className}`).toBe('function');
	return new (Type as new () => unknown)();
}

/**
 * The node listed in n8n.nodes whose description has the display name MET Norway Weather. Each
 * entry dist/nodes/<dir>/<Name>.node.js is loaded from nodes/<dir>/<Name>.node.ts as the
 * exported class <Name>.
 */
export async function loadWeatherNode(): Promise<LoadedNode> {
	const listed = n8nSection().nodes;
	expect(Array.isArray(listed), 'package.json has no n8n.nodes list').toBe(true);
	const found: LoadedNode[] = [];
	for (const entry of listed as unknown[]) {
		const match = /^dist\/(nodes\/(?:[A-Za-z0-9_-]+\/)*([A-Za-z0-9_]+))\.node\.js$/.exec(String(entry));
		expect(match, `n8n.nodes lists ${String(entry)}, not dist/nodes/<dir>/<Name>.node.js`).not.toBeNull();
		const [, path, className] = match as RegExpExecArray;
		const file = `${path as string}.node.ts`;
		const instance = (await loadClass(file, className as string)) as LoadedNode['instance'];
		if (instance?.description?.displayName === nodeDisplayName) {
			found.push({ file, instance });
		}
	}
	expect(found.length, `nodes in n8n.nodes with display name ${nodeDisplayName}`).toBe(1);
	return found[0] as LoadedNode;
}

/** The credential type in n8n.credentials with the display name MET Norway Weather API. */
export async function loadWeatherCredential(): Promise<LoadedCredential> {
	const listed = n8nSection().credentials;
	expect(Array.isArray(listed), 'package.json has no n8n.credentials list').toBe(true);
	const found: LoadedCredential[] = [];
	for (const entry of listed as unknown[]) {
		const match = /^dist\/credentials\/([A-Za-z0-9_]+)\.credentials\.js$/.exec(String(entry));
		expect(match, `n8n.credentials lists ${String(entry)}`).not.toBeNull();
		const className = (match as RegExpExecArray)[1] as string;
		const instance = (await loadClass(`credentials/${className}.credentials.ts`, className)) as {
			name?: unknown;
			displayName?: unknown;
			properties?: Array<{ displayName?: unknown; name?: unknown }>;
		};
		if (instance.displayName !== credentialDisplayName) {
			continue;
		}
		const contact = (instance.properties ?? []).find((field) => field.displayName === 'Contact');
		expect(contact, 'the credential has no Contact field').toBeDefined();
		found.push({ name: String(instance.name), contactField: String(contact?.name) });
	}
	expect(found.length, `credential types with display name ${credentialDisplayName}`).toBe(1);
	return found[0] as LoadedCredential;
}
