// Finds the MET Norway Weather Alert Trigger the way n8n finds a node: from the n8n section of
// package.json. Used by trigger.steps.mts. It is not a test and defines no steps.
// The modules are loaded with a dynamic import, so a missing node fails the scenarios that need it
// and not the loading of this file.

import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { expect } from 'vitest';
import { readPackageJson, repoFile } from '../ROA-11/package-loader.mts';

export const triggerDisplayName = 'MET Norway Weather Alert Trigger';

export interface LoadedTrigger {
	/** The source file, relative to the top of the repository. */
	file: string;
	instance: {
		description: {
			displayName?: unknown;
			name?: unknown;
			version?: unknown;
			polling?: unknown;
			group?: unknown;
			credentials?: unknown;
			properties?: unknown;
		};
		poll?: unknown;
	};
}

async function loadClass(file: string, className: string): Promise<unknown> {
	expect(existsSync(repoFile(file)), `${file} does not exist`).toBe(true);
	const loaded = (await import(/* @vite-ignore */ pathToFileURL(repoFile(file)).href)) as Record<string, unknown>;
	const Type = loaded[className];
	expect(typeof Type, `${file} exports no class ${className}`).toBe('function');
	return new (Type as new () => unknown)();
}

/**
 * The node listed in n8n.nodes whose description has the display name MET Norway Weather Alert
 * Trigger. Each entry dist/nodes/<dir>/<Name>.node.js is loaded from nodes/<dir>/<Name>.node.ts as
 * the exported class <Name>, created without arguments.
 */
export async function loadAlertTrigger(): Promise<LoadedTrigger> {
	const section = readPackageJson().n8n as Record<string, unknown> | undefined;
	expect(section !== null && typeof section === 'object', 'package.json has no n8n section').toBe(true);
	const listed = (section as Record<string, unknown>).nodes;
	expect(Array.isArray(listed), 'package.json has no n8n.nodes list').toBe(true);
	const found: LoadedTrigger[] = [];
	for (const entry of listed as unknown[]) {
		const match = /^dist\/(nodes\/(?:[A-Za-z0-9_-]+\/)*([A-Za-z0-9_]+))\.node\.js$/.exec(String(entry));
		expect(match, `n8n.nodes lists ${String(entry)}, not dist/nodes/<dir>/<Name>.node.js`).not.toBeNull();
		const [, path, className] = match as RegExpExecArray;
		const file = `${path as string}.node.ts`;
		const instance = (await loadClass(file, className as string)) as LoadedTrigger['instance'];
		if (instance?.description?.displayName === triggerDisplayName) {
			found.push({ file, instance });
		}
	}
	expect(found.length, `nodes in n8n.nodes with display name ${triggerDisplayName}`).toBe(1);
	return found[0] as LoadedTrigger;
}
