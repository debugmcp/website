// Run with: node --test .github/license-scan/no-dependencies.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'no-dependencies.mjs');

const ROOT = { SPDXID: 'SPDXRef-github-debugmcp-website-main-1', name: 'com.github.debugmcp/website', versionInfo: 'main' };
const action = (name, sha) => ({
  SPDXID: `SPDXRef-githubactions-${name.replace('/', '-')}-${sha}`,
  name,
  versionInfo: sha,
  externalRefs: [{ referenceCategory: 'PACKAGE-MANAGER', referenceType: 'purl', referenceLocator: `pkg:githubactions/${name}@${sha}` }],
});
const npm = (name, version, license) => ({
  SPDXID: `SPDXRef-npm-${name}-${version}`,
  name,
  versionInfo: version,
  ...(license ? { licenseConcluded: license } : {}),
  externalRefs: [{ referenceCategory: 'PACKAGE-MANAGER', referenceType: 'purl', referenceLocator: `pkg:npm/${name}@${version}` }],
});
const sbom = (packages, describes = ROOT.SPDXID) => ({
  sbom: {
    name: 'com.github.debugmcp/website',
    packages,
    // As GitHub writes it: one DESCRIBES row for the repository, and a DEPENDS_ON row from the
    // repository to every other package.
    relationships: [
      ...(describes ? [{ spdxElementId: 'SPDXRef-DOCUMENT', relationshipType: 'DESCRIBES', relatedSpdxElement: describes }] : []),
      ...packages
        .filter((entry) => entry !== null && typeof entry === 'object' && entry.SPDXID !== ROOT.SPDXID)
        .map((entry) => ({ spdxElementId: ROOT.SPDXID, relationshipType: 'DEPENDS_ON', relatedSpdxElement: entry.SPDXID })),
    ],
  },
});

function run(content) {
  const dir = mkdtempSync(path.join(tmpdir(), 'no-deps-'));
  const file = path.join(dir, 'sbom.json');
  if (content !== undefined) writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  const result = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return { code: result.status, out: result.stdout + result.stderr };
}

test('passes when the graph holds the repository itself and nothing else', () => {
  const { code, out } = run(sbom([ROOT]));
  assert.equal(code, 0);
  assert.match(out, /no dependencies/i);
});

test('passes when the only other packages are the GitHub Actions of the workflows', () => {
  const { code, out } = run(sbom([ROOT, action('actions/checkout', 'abc123'), action('actions/dependency-review-action', 'def456')]));
  assert.equal(code, 0);
  assert.match(out, /2 GitHub Actions/);
});

test('fails and names the package when the graph holds a dependency', () => {
  const { code, out } = run(sbom([ROOT, action('actions/checkout', 'abc123'), npm('left-pad', '1.3.0', 'WTFPL')]));
  assert.equal(code, 1);
  assert.match(out, /pkg:npm\/left-pad@1\.3\.0/);
  assert.match(out, /WTFPL/);
});

test('fails for a dependency whose license is on the allow list too: any dependency is news here', () => {
  const { code, out } = run(sbom([ROOT, npm('ms', '2.1.3', 'MIT')]));
  assert.equal(code, 1);
  assert.match(out, /pkg:npm\/ms@2\.1\.3/);
});

test('fails for a package without a package URL that is not the repository itself', () => {
  const { code, out } = run(sbom([ROOT, { SPDXID: 'SPDXRef-x', name: 'mystery', versionInfo: '1' }]));
  assert.equal(code, 1);
  assert.match(out, /mystery/);
});

test('a package that only claims the name of an action in its name field is still a dependency', () => {
  const { code, out } = run(sbom([ROOT, npm('actions/checkout', '1.0.0', 'MIT')]));
  assert.equal(code, 1);
  assert.match(out, /pkg:npm\/actions\/checkout@1\.0\.0/);
});

test('exit 2 when the file is missing', () => {
  assert.equal(run(undefined).code, 2);
});

test('exit 2 when the file is not JSON', () => {
  assert.equal(run('<html>rate limited</html>').code, 2);
});

test('exit 2 when there is no package list', () => {
  assert.equal(run({ sbom: { name: 'x' } }).code, 2);
  assert.equal(run({ message: 'Not Found' }).code, 2);
});

test('exit 2 when the graph does not say which package is the repository', () => {
  const { code, out } = run(sbom([ROOT, action('actions/checkout', 'abc123')], null));
  assert.equal(code, 2);
  assert.match(out, /does not say which package is the repository/);
});

test('a package the repository depends on is not taken for the repository', () => {
  // Only the DESCRIBES row names the repository; the DEPENDS_ON rows name everything else.
  const { code, out } = run(sbom([ROOT, npm('left-pad', '1.3.0', 'WTFPL')]));
  assert.equal(code, 1);
  assert.match(out, /1 dependencies found/);
});

test('the declared license is shown when GitHub concluded none', () => {
  const entry = { ...npm('left-pad', '1.3.0'), licenseDeclared: 'WTFPL' };
  const { code, out } = run(sbom([ROOT, entry]));
  assert.equal(code, 1);
  assert.match(out, /\(WTFPL\)/);
});

test('says so when there is no license data', () => {
  const { out } = run(sbom([ROOT, npm('left-pad', '1.3.0')]));
  assert.match(out, /\(no license data\)/);
});

test('a name cannot start a new line or a runner command in the annotation', () => {
  const entry = { SPDXID: 'SPDXRef-x', name: 'evil\n::error::fake%0Aline', versionInfo: '1' };
  const { code, out } = run(sbom([ROOT, entry]));
  assert.equal(code, 1);
  assert.equal(out.split('\n').filter((line) => line.startsWith('::error::')).length, 1);
  assert.doesNotMatch(out, /%0A/);
});

test('exit 2 when the package the graph describes is not in the list', () => {
  assert.equal(run(sbom([action('actions/checkout', 'abc123')])).code, 2);
});

test('exit 2 when a package entry is not an object', () => {
  assert.equal(run(sbom([ROOT, 'left-pad'])).code, 2);
});
