// Step definitions for test/acceptance/ROA-117/release.feature. See README.md in this directory.
// The steps read files of the package and run npm run build and npm run lint. No request is sent.

import { AfterAll, Before, Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	builtPackage,
	codexFileOf,
	expectCategories,
	expectCodexExists,
	expectDifferentFiles,
	expectIconFile,
	expectLightAndDark,
	expectNoWarningOf,
	expectNoWord,
	expectSquareSvg,
	iconFiles,
	iconOf,
	listedFiles,
	longRunMs,
	namesToCheck,
	removeBuilds,
	runLint,
	type Built,
	type IconFiles,
	type Listed,
} from './checks.mts';

// A build or a lint run takes several seconds of real time, more than vitest's default of 5 seconds
// for a test. The limit is read when the scenarios are collected, after this file has run.
vi.setConfig({ testTimeout: 2 * longRunMs });

interface Roa117 {
	built?: Built;
	codex?: Array<{ node: Listed; file: string }>;
	icons?: Array<{ listed: Listed; icon: unknown; variants?: { light: string; dark: string } }>;
	files?: IconFiles[];
	repository?: boolean;
	lintOutput?: string;
	reviewed?: IconFiles[];
	names?: Array<{ what: string; text: unknown }>;
}

interface State {
	roa117?: Roa117;
	config: { stepTimeout: number };
}

function roa117Of(state: State): Roa117 {
	state.roa117 ??= {};
	return state.roa117;
}

function builtOf(state: State): Built {
	const built = roa117Of(state).built;
	expect(built, 'the built package of the scenario').toBeDefined();
	return built as Built;
}

// Every step may wait for a build or a lint run.
Before(async (state: State) => {
	state.config.stepTimeout = longRunMs;
});

AfterAll(async () => {
	removeBuilds();
});

Given(/^the built package$/, async (state: State) => {
	roa117Of(state).built = await builtPackage();
});

// Criterion 1

When(/^the codex file n8n reads for every node listed in the package is opened$/, (state: State) => {
	const nodes = listedFiles(builtOf(state)).filter((listed) => listed.kind === 'node');
	expect(nodes.length, 'nodes listed in the package').toBeGreaterThan(0);
	roa117Of(state).codex = nodes.map((node) => ({ node, file: codexFileOf(node) }));
});

Then(/^the file exists$/, (state: State) => {
	const codex = roa117Of(state).codex;
	expect(codex, 'the codex files of the scenario').toBeDefined();
	for (const { node } of codex ?? []) {
		expectCodexExists(node);
	}
});

Then(/^its categories are exactly "([^"]*)" and "([^"]*)"$/, (state: State, first: string, second: string) => {
	const codex = roa117Of(state).codex;
	expect(codex, 'the codex files of the scenario').toBeDefined();
	for (const { node, file } of codex ?? []) {
		expectCategories(node, file, [first, second]);
	}
});

// Criterion 2

When(/^the icon of every node and credential listed in the package is read$/, (state: State) => {
	const listed = listedFiles(builtOf(state));
	roa117Of(state).icons = listed.map((entry) => ({ listed: entry, icon: iconOf(entry) }));
});

function iconsOf(state: State): NonNullable<Roa117['icons']> {
	const icons = roa117Of(state).icons;
	expect(icons, 'the icons of the scenario').toBeDefined();
	return icons ?? [];
}

Then(/^it names a light variant and a dark variant$/, (state: State) => {
	for (const icon of iconsOf(state)) {
		icon.variants = expectLightAndDark(icon.listed, icon.icon);
	}
});

Then(/^both are files ending in "([^"]*)" that exist in the built package$/, (state: State, ending: string) => {
	const built = builtOf(state);
	roa117Of(state).files = iconsOf(state).map(({ listed, icon, variants }) => {
		const { light, dark } = variants ?? expectLightAndDark(listed, icon);
		return {
			entry: listed.entry,
			light: expectIconFile(built, listed, light, ending),
			dark: expectIconFile(built, listed, dark, ending),
		};
	});
});

function filesOf(state: State): IconFiles[] {
	const files = roa117Of(state).files;
	expect(files, 'the icon files of the scenario').toBeDefined();
	return files ?? [];
}

Then(/^the light and the dark variant are different files$/, (state: State) => {
	for (const files of filesOf(state)) {
		expectDifferentFiles(files);
	}
});

Then(
	/^in each file the root element's viewBox has equal width and height, or, without a viewBox, its width and height attributes are equal$/,
	(state: State) => {
		for (const files of filesOf(state)) {
			expectSquareSvg(files.light);
			expectSquareSvg(files.dark);
		}
	},
);

// Criterion 3

Given(/^the repository$/, (state: State) => {
	roa117Of(state).repository = true;
});

When(/^lint runs as npm run check runs it$/, async (state: State) => {
	const roa117 = roa117Of(state);
	expect(roa117.repository, 'the repository of the scenario').toBe(true);
	roa117.lintOutput = await runLint();
});

Then(/^it reports no warning of the rule (\S+)$/, (state: State, rule: string) => {
	const output = roa117Of(state).lintOutput;
	expect(output, 'the lint output of the scenario').toBeDefined();
	expectNoWarningOf(output ?? '', rule);
});

// Criterion 4. The comparison is left to review.

Given(/^the light and dark icons of every node and the credential$/, async (state: State) => {
	roa117Of(state).reviewed = iconFiles(await builtPackage());
});

When(/^a reviewer compares them with MET Norway's logo, Yr's logo and Yr's weather symbols$/, (state: State) => {
	expect(roa117Of(state).reviewed, 'the icons given to the reviewer').toBeDefined();
});

Then(/^none copies or imitates them$/, (state: State) => {
	// Left to review. Only checks that the icons of every node and the credential have been read.
	const reviewed = roa117Of(state).reviewed ?? [];
	expect(reviewed.length, 'icons read for review').toBeGreaterThan(0);
	expect(reviewed.some((files) => files.entry.endsWith('.credentials.js')), 'the credential icon is among them').toBe(true);
});

// Criterion 5

Given(
	/^the package name, and the name and display name of every node and credential listed in the package$/,
	async (state: State) => {
		roa117Of(state).names = namesToCheck(await builtPackage());
	},
);

Then(/^none contains the word "([^"]*)", in any letter case$/, (state: State, word: string) => {
	const names = roa117Of(state).names;
	expect(names, 'the names of the scenario').toBeDefined();
	expectNoWord(names ?? [], word);
});
