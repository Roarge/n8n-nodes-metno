// Test support only. This file is never compiled into dist/ and never ships with the package.
//
// Vitest loads this file before every test file (see vitest.config.mts). It blocks real
// network access, so a test that reaches the live API fails with a clear message. Tests work
// from recorded responses under test/fixtures/ instead.
//
// Covered: the global fetch, node:http, node:https, node:net and node:tls. A blocked call
// throws at the call site. In case the code under test catches that error, the attempt is
// also recorded and the test fails afterwards.

import http from 'node:http';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import tls from 'node:tls';
import { afterEach } from 'vitest';

const blockedAttempts: string[] = [];

/** Returns and clears the blocked attempts recorded since the last call. */
export function takeBlockedAttempts(): string[] {
	return blockedAttempts.splice(0);
}

function block(kind: string, target: string): Error {
	const message =
		`Network access is blocked in tests: ${kind} to ${target}. ` +
		'Use a recorded response from test/fixtures/ instead of calling a real server.';
	blockedAttempts.push(message);
	return new Error(message);
}

function describeTarget(value: unknown): string {
	if (typeof value === 'string') return value;
	if (value instanceof URL) return value.href;
	if (typeof Request !== 'undefined' && value instanceof Request) return value.url;
	if (typeof value === 'number') return `port ${value}`;
	if (value && typeof value === 'object') {
		const options = value as { href?: string; host?: string; hostname?: string; port?: unknown };
		if (options.href) return options.href;
		const host = options.hostname ?? options.host ?? 'localhost';
		return options.port === undefined ? host : `${host}:${String(options.port)}`;
	}
	return 'an unknown address';
}

globalThis.fetch = (async (input: unknown) => {
	throw block('fetch', describeTarget(input));
}) as typeof fetch;

for (const [name, module] of [
	['node:http', http],
	['node:https', https],
] as const) {
	const blocked = (target: unknown) => {
		throw block(`${name} request`, describeTarget(target));
	};
	module.request = blocked as typeof module.request;
	module.get = blocked as typeof module.get;
}

const blockedConnect = (target: unknown) => {
	throw block('socket connection', describeTarget(target));
};
net.connect = blockedConnect as typeof net.connect;
net.createConnection = blockedConnect as typeof net.createConnection;
tls.connect = blockedConnect as typeof tls.connect;

// Catch-all for sockets created any other way. Connections to a local path (IPC) stay
// allowed, because the test runner may use them to talk to its own workers.
const originalSocketConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function connect(this: net.Socket, ...args: unknown[]) {
	const [first] = args;
	const isLocalPath =
		(typeof first === 'string' && Number.isNaN(Number(first))) ||
		(first !== null && typeof first === 'object' && 'path' in first);
	if (!isLocalPath) {
		throw block('socket connection', describeTarget(first));
	}
	return (originalSocketConnect as (...a: unknown[]) => net.Socket).apply(this, args);
} as typeof net.Socket.prototype.connect;

// Make the replacements visible to code that uses named ES module imports, such as
// `import { request } from 'node:https'`.
syncBuiltinESMExports();

afterEach(() => {
	const attempts = takeBlockedAttempts();
	if (attempts.length > 0) {
		throw new Error(attempts.join('\n'));
	}
});
