# debugmcp.io

Source for the mcp-debugger project website, served by GitHub Pages at https://debugmcp.io.

- Single static page, no build step, no external resources (fonts, scripts, and styles are all inline/system).
- Deploy: push to `main`; Pages publishes from the repo root.
- Custom domain is set via the `CNAME` file; DNS lives at the registrar (see debugmcp/ops runbooks).
- License scan: `.github/workflows/license-scan.yml` runs on every pull request, on every push to `main` and weekly. Two checks: on a pull request, GitHub's dependency review compares the license of each dependency the pull request adds or changes with an allow list (development dependencies and the repository's own workspace packages are passed over); and for `main`, a check that GitHub's dependency graph lists nothing but the repository itself and the GitHub Actions of the workflows. Both report; neither blocks.
