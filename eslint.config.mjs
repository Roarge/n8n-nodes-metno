import { readFileSync } from 'node:fs';

import { config } from '@n8n/node-cli/eslint';

// Temporary set-up for a package that has no node yet.
//
// The default n8n configuration rejects a package.json whose "n8n.nodes" list is empty. Until
// the first node exists, this file turns off exactly the two rules that check this, for
// package.json only, and "n8n.strict" in package.json is false because strict mode only
// accepts the unchanged default file.
//
// As soon as "n8n.nodes" lists a node, linting stops with an instruction to restore the
// default. The pull request that adds the first node must then:
//   1. replace this whole file with the default two lines:
//        import { config } from '@n8n/node-cli/eslint';
//        export default config;
//   2. set "n8n.strict" to true in package.json.

const packageJson = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const nodes = packageJson.n8n?.nodes ?? [];

if (nodes.length > 0) {
	throw new Error(
		'package.json now lists a node. Restore the default eslint.config.mjs and set ' +
			'"n8n.strict" to true, as the comment at the top of eslint.config.mjs describes.',
	);
}

export default [
	...config,
	{
		files: ['package.json'],
		rules: {
			'n8n-nodes-base/community-package-json-n8n-nodes-empty': 'off',
			'@n8n/community-nodes/n8n-object-validation': 'off',
		},
	},
];
