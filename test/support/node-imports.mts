// Test support only. Reads the code under nodes/ and credentials/ with the TypeScript compiler and
// lists the places where it names a module that the node may not load, and a few names that the
// node has no use for. The files are read as text and none of them is loaded. There are two
// callers: test/support/node-imports.test.mts runs the check over this tree in every test run, and
// .github/scripts/node-imports.sh runs it through node-imports-cli.mts over the files of a pull
// request, with the copy of the base branch.
//
// The check has two parts of different strength.
//
// The rule is an allow-list for the module names in these places: import declarations (import type
// included), export declarations with a module name, import types (import('x') in a type),
// import x = require('x') and dynamic imports. Triple-slash reference directives and
// declare module 'x' blocks are not read, as they load nothing when the code runs. A module name is accepted
// when it is a plain string, written with letters, digits and @ . _ / - only, and either
// - relative (starting with ./ or ../, or exactly . or ..) and, joined to the folder of the file,
//   leads into nodes/ or credentials/ or to package.json at the top, or
// - the name of a package listed under dependencies or peerDependencies in package.json, or a path
//   inside such a package, with no empty, . or .. part. The package is the first part of the
//   name, or the first two when the name starts with @.
// Every other name is refused, among them development dependencies, node: and other built-in
// modules, absolute paths, names starting with #, and addresses such as file: or data:. A dynamic
// import, with or without a phase such as import.defer(...), is refused whatever it names. So is
// import.meta in any form: the package is built as CommonJS, and under Vitest
// import.meta.glob(...) loads modules.
//
// The rest is hygiene in a few plain forms: the names require and module used as values where no
// declaration in the file that exists when the code runs gives them (a parameter, a variable, a
// destructured name, a function, a class or an import of that name in an enclosing scope), a
// property named require read from an object (x.require, x['require'], const { require } = x), and
// names starting with __vite or __vitest used as values, which the module runner of Vitest puts in
// scope. Code that runs in the test process has other ways to reach the
// module loader, and this part does not look for them.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import ts from 'typescript';

export interface ImportProblem {
	/** Relative to the top folder of the tree, with forward slashes. */
	file: string;
	line: number;
	/** The module name as TypeScript reads it, or the expression that loads a module. */
	name: string;
	problem: string;
}

const plainName = /^[A-Za-z0-9@._/-]+$/;
const relativeName = /^\.\.?(\/|$)/;
const inTheTwoFolders = /^(nodes|credentials)(\/|$)/;

// Why the module name <name> in the file <file> is refused, or undefined when it is accepted.
function nameProblem(file: string, name: string, packages: ReadonlySet<string>): string | undefined {
	if (!plainName.test(name)) return 'a module name is written with letters, digits and @ . _ / - only';
	if (relativeName.test(name)) {
		const target = posix.normalize(posix.join(posix.dirname(file), name));
		if (target === 'package.json' || inTheTwoFolders.test(target)) return undefined;
		return 'a relative module name leads to a file in nodes/ or credentials/, or to package.json at the top';
	}
	const parts = name.split('/');
	if (name.startsWith('/') || parts.some((part) => part === '' || part === '.' || part === '..')) {
		return 'a package name has no empty, . or .. part, and an absolute path is not accepted';
	}
	const packageName = name.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? '');
	if (!packages.has(packageName)) {
		return `${packageName} is not listed under dependencies or peerDependencies in package.json`;
	}
	return undefined;
}

// Whether the identifier stands for a value, as opposed to a property name, a label or the name a
// declaration introduces.
function isValueReference(node: ts.Identifier): boolean {
	const parent = node.parent;
	if (ts.isPropertyAccessExpression(parent)) return parent.expression === node;
	if (ts.isQualifiedName(parent)) return parent.left === node;
	if (ts.isShorthandPropertyAssignment(parent)) return true;
	if (ts.isBindingElement(parent)) return parent.initializer === node;
	if (ts.isExportSpecifier(parent)) return parent.propertyName === node || parent.propertyName === undefined;
	if (ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent)) return false;
	if (ts.isImportSpecifier(parent)) return false;
	const named = parent as ts.Node & { name?: ts.Node };
	return named.name !== node;
}

// Whether a call of <callee> is a dynamic import: import(...), or a form with a phase such as
// import.defer(...) or import.source(...).
function isDynamicImport(callee: ts.Expression): boolean {
	return (
		callee.kind === ts.SyntaxKind.ImportKeyword ||
		(ts.isMetaProperty(callee) && callee.keywordToken === ts.SyntaxKind.ImportKeyword)
	);
}

// A type checker for <source> alone, with no library and no other file. It is used only to find
// which declaration a name refers to.
function checkerFor(source: ts.SourceFile): ts.TypeChecker {
	const host: ts.CompilerHost = {
		getSourceFile: (name) => (name === source.fileName ? source : undefined),
		getDefaultLibFileName: () => '/lib.d.ts',
		writeFile: () => undefined,
		getCurrentDirectory: () => '/',
		getCanonicalFileName: (name) => name,
		useCaseSensitiveFileNames: () => true,
		getNewLine: () => '\n',
		fileExists: (name) => name === source.fileName,
		readFile: () => undefined,
	};
	return ts.createProgram([source.fileName], { noLib: true, noResolve: true, types: [] }, host).getTypeChecker();
}

// Whether <node> lies in a declaration marked with declare, which gives a name no value when the
// code runs.
function isAmbient(node: ts.Node): boolean {
	for (let current: ts.Node | undefined = node; current !== undefined; current = current.parent) {
		if (ts.canHaveModifiers(current) && ts.getModifiers(current)?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword)) {
			return true;
		}
	}
	return false;
}

// Whether <declaration> gives its name a value when the code runs: not under declare, not an import
// of types only, and not a function without a body.
function existsAtRunTime(declaration: ts.Declaration): boolean {
	if (isAmbient(declaration)) return false;
	if (ts.isFunctionDeclaration(declaration) && declaration.body === undefined) return false;
	if (ts.isImportClause(declaration) || ts.isImportEqualsDeclaration(declaration)) return !declaration.isTypeOnly;
	if (ts.isNamespaceImport(declaration)) return !declaration.parent.isTypeOnly;
	if (ts.isImportSpecifier(declaration)) return !declaration.isTypeOnly && !declaration.parent.parent.isTypeOnly;
	return true;
}

const requireProperty = 'reading a property named require is not accepted, as require can load any module';
const viteName = /^__vite/;

/** The places in <text>, the source of the file <file>, that the check refuses. */
export function sourceImportProblems(file: string, text: string, packages: ReadonlySet<string>): ImportProblem[] {
	// The file name given to the compiler is fixed, so that the checker below finds the file under it.
	const source = ts.createSourceFile('/source.ts', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
	const problems: ImportProblem[] = [];
	let checker: ts.TypeChecker | undefined;
	// Whether the name <node> stands for refers to a declaration in this file that exists when the
	// code runs, such as a parameter, a variable, a destructured name, a function, a class or an import.
	const declaredHere = (node: ts.Identifier): boolean => {
		checker ??= checkerFor(source);
		const parent = node.parent;
		const symbol = ts.isShorthandPropertyAssignment(parent)
			? checker.getShorthandAssignmentValueSymbol(parent)
			: ts.isExportSpecifier(parent)
				? checker.getExportSpecifierLocalTargetSymbol(parent)
				: checker.getSymbolAtLocation(node);
		return (symbol?.declarations ?? []).some(
			(declaration) => declaration.getSourceFile() === source && existsAtRunTime(declaration),
		);
	};
	const report = (node: ts.Node, name: string, problem: string): void => {
		const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
		problems.push({ file, line: line + 1, name, problem });
	};
	const checkName = (node: ts.Node, specifier: ts.Node): void => {
		if (!ts.isStringLiteral(specifier)) {
			report(node, specifier.getText(source), 'a module name is a plain string');
			return;
		}
		const problem = nameProblem(file, specifier.text, packages);
		if (problem !== undefined) report(node, specifier.text, problem);
	};
	const visit = (node: ts.Node): void => {
		if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier !== undefined) {
			checkName(node, node.moduleSpecifier);
		} else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
			checkName(node, node.moduleReference.expression);
		} else if (ts.isImportTypeNode(node)) {
			checkName(node, ts.isLiteralTypeNode(node.argument) ? node.argument.literal : node.argument);
		} else if (ts.isCallExpression(node) && isDynamicImport(node.expression)) {
			const loadedNames = node.arguments.map((argument) => argument.getText(source)).join(', ');
			const loaded = `${node.expression.getText(source)}(${loadedNames})`;
			report(node, loaded, 'a dynamic import is not accepted. Import the module with an import declaration');
		} else if (
			(ts.isPropertyAccessExpression(node) && node.name.text === 'require') ||
			(ts.isElementAccessExpression(node) &&
				ts.isStringLiteralLike(node.argumentExpression) &&
				node.argumentExpression.text === 'require')
		) {
			report(node, node.getText(source), requireProperty);
		} else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
			const key = node.propertyName ?? node.name;
			if ((ts.isIdentifier(key) || ts.isStringLiteralLike(key)) && key.text === 'require') {
				report(node, node.getText(source), requireProperty);
			}
		} else if (ts.isIdentifier(node) && node.text === 'require' && isValueReference(node) && !declaredHere(node)) {
			report(node, 'require', 'the name require is not accepted as a value, as it can load any module');
		} else if (ts.isIdentifier(node) && node.text === 'module' && isValueReference(node) && !declaredHere(node)) {
			report(node, 'module', 'the name module is not accepted as a value, as it gives access to require');
		} else if (ts.isIdentifier(node) && viteName.test(node.text) && isValueReference(node)) {
			report(node, node.text, 'names starting with __vite or __vitest belong to the module runner of Vitest');
		} else if (
			ts.isMetaProperty(node) &&
			node.keywordToken === ts.SyntaxKind.ImportKeyword &&
			node.name.text === 'meta'
		) {
			const parent = node.parent;
			const read = ts.isPropertyAccessExpression(parent) && parent.expression === node ? `.${parent.name.text}` : '';
			report(
				node,
				`import.meta${read}`,
				'import.meta is not accepted, as the package is built as CommonJS and under Vitest import.meta.glob loads modules',
			);
		}
		ts.forEachChild(node, visit);
	};
	visit(source);
	return problems;
}

// Script and TypeScript files in any letter case. The pull request check accepts only .ts files
// under nodes/ and credentials/, and the others are read here as well.
const codeFile = /\.(c|m)?(j|t)sx?$/i;

// Control characters, and the line and paragraph separators, written as \u escapes, so that text
// taken from the code read stays on one line.
const unprintable = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
export function printable(text: string): string {
	return text.replace(unprintable, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/**
 * A problem on one line, as file:line: name: problem. The file and the module name come from the
 * code read, so control characters in the line are escaped.
 */
export function formatProblem(problem: ImportProblem): string {
	return printable(`${problem.file}:${problem.line}: ${problem.name}: ${problem.problem}`);
}

/**
 * Reads every code file under nodes/ and credentials/ of the tree at <root>, with the packages
 * listed under dependencies and peerDependencies in its package.json. Returns the files read and
 * the problems found, sorted by file and line. A symbolic link is reported, not followed.
 */
export function checkTree(root: string): { files: string[]; problems: ImportProblem[] } {
	const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
		dependencies?: Record<string, string>;
		peerDependencies?: Record<string, string>;
	};
	const packages = new Set([
		...Object.keys(manifest.dependencies ?? {}),
		...Object.keys(manifest.peerDependencies ?? {}),
	]);
	const files: string[] = [];
	const problems: ImportProblem[] = [];
	for (const folder of ['nodes', 'credentials']) {
		if (!existsSync(join(root, folder))) continue;
		for (const entry of readdirSync(join(root, folder), { recursive: true, withFileTypes: true })) {
			const file = relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/');
			if (entry.isSymbolicLink()) {
				problems.push({ file, line: 0, name: '(symbolic link)', problem: 'a symbolic link is not read' });
			} else if (entry.isFile() && codeFile.test(entry.name)) {
				files.push(file);
				problems.push(...sourceImportProblems(file, readFileSync(join(root, file), 'utf8'), packages));
			}
		}
	}
	files.sort();
	problems.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1));
	return { files, problems };
}
