# debugmcp.io

Source for the mcp-debugger project website, served by GitHub Pages at https://debugmcp.io.

- Single static page, no build step, no external resources (fonts, scripts, and styles are all inline/system).
- Deploy: push to `main`; Pages publishes from the repo root.
- Custom domain is set via the `CNAME` file; DNS lives at the registrar (see debugmcp/ops runbooks).
- License scan: `.github/workflows/license-scan.yml` runs on every pull request, on every push to `main` and weekly. It checks that the site still has no dependencies and reviews the license of any dependency a pull request adds. It reports; it does not block.
