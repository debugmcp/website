#!/usr/bin/env node
/**
 * The whole-repository half of the license scan (.github/workflows/license-scan.yml).
 *
 * This site is one hand-written page: it has no dependencies, so there is no license to judge.
 * What can be checked is that this stays true. GitHub's dependency graph lists the packages
 * named by the manifests and lockfiles on the default branch, for the package ecosystems and
 * file formats it supports. This script passes when that list holds the repository itself and the GitHub Actions the workflows use (build automation, not
 * part of the site), and fails for anything else, whatever its license: a first dependency is
 * something a person looks at, and the place to judge licenses across a tree is the baseline
 * scan of debugmcp/mcp-debugger (scripts/license-scan/baseline.mjs), to be brought here then.
 *
 * What this does not see: a manifest in a format the dependency graph does not read; a pull
 * request's own changes (the graph is of the default branch; a pull request is read by the
 * dependency review job); code pasted into the page by hand; and a script or stylesheet the
 * page loads from another site.
 *
 * Usage: node no-dependencies.mjs <sbom.json>   (the answer of GET /repos/{repo}/dependency-graph/sbom)
 * Exit code: 0 no dependencies, 1 the graph holds one, 2 the graph could not be read (so that a
 * missing or changed answer is noticed, not passed).
 */
import { readFileSync } from 'node:fs';

const stop = (message) => {
  console.log(`::error::${message}`);
  process.exit(2);
};

const file = process.argv[2];
if (!file) stop('Usage: node no-dependencies.mjs <sbom.json>');
let document;
try {
  document = JSON.parse(readFileSync(file, 'utf8'));
} catch (error) {
  stop(`GitHub's dependency graph could not be read from ${file}: ${error.message}`);
}
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const graph = isObject(document) ? document.sbom : undefined;
if (!isObject(graph) || !Array.isArray(graph.packages) || !graph.packages.every(isObject)) {
  stop("GitHub's dependency graph has no list of packages.");
}
// The graph says which of its packages is the repository itself.
const described = (Array.isArray(graph.relationships) ? graph.relationships : [])
  .filter((relation) => isObject(relation) && relation.relationshipType === 'DESCRIBES')
  .map((relation) => relation.relatedSpdxElement);
if (described.length === 0) stop("GitHub's dependency graph does not say which package is the repository.");
if (!graph.packages.some((entry) => described.includes(entry.SPDXID))) {
  stop("The package GitHub's dependency graph describes as the repository is not in its list.");
}

const packageUrl = (entry) => {
  const refs = Array.isArray(entry.externalRefs) ? entry.externalRefs : [];
  const ref = refs.find((candidate) => isObject(candidate) && candidate.referenceType === 'purl');
  return ref && typeof ref.referenceLocator === 'string' ? ref.referenceLocator : undefined;
};
const others = graph.packages.filter((entry) => !described.includes(entry.SPDXID));
const actions = others.filter((entry) => (packageUrl(entry) ?? '').startsWith('pkg:githubactions/'));
const dependencies = others.filter((entry) => !actions.includes(entry));

if (dependencies.length === 0) {
  console.log(`No dependencies: GitHub's dependency graph holds the repository itself and ${actions.length} GitHub Action${actions.length === 1 ? '' : 's'} of the workflows.`);
  process.exit(0);
}
// Annotation text: one line, no characters the runner reads as a command.
const clean = (value) => String(value).replace(/[%\r\n]/g, ' ');
for (const entry of dependencies) {
  const name = packageUrl(entry) ?? `${entry.name ?? 'a package without a name'} ${entry.versionInfo ?? ''}`.trim();
  const license = entry.licenseConcluded ?? entry.licenseDeclared ?? 'no license data';
  console.log(`::error::${clean(name)} (${clean(license)}) is in GitHub's dependency graph for this repository.`);
}
console.log(`${dependencies.length} dependencies found. This site is expected to have none: see the head of .github/license-scan/no-dependencies.mjs.`);
process.exit(1);
