# Releasing

A release is needed when the API gets something this node should know, or the node itself changes, not with every release of the site. The weekly workflow "API changes" fails when the API has a new search parameter or value.

1. Raise the version in `package.json`, `package-lock.json` (`npm install --package-lock-only`) and `nodes/Filmstills/version.ts`, and describe the change in `CHANGELOG.md`.
2. `npm run lint` and `npm test`.
3. Merge to `main`, then push the tag: `git tag v0.1.0 && git push origin v0.1.0`.

GitHub Actions runs the tests and publishes to npm with provenance. n8n verifies only packages published this way, so never publish from your machine. `npm run release` is for the workflow: on your machine it would rewrite the changelog.

## The first release

npm can only trust a package that exists, so the first release needs a token:

1. npmjs.com → Access Tokens → Generate New Token → Granular: read and write for the `@filmstills` scope, the shortest expiry, two-factor bypass allowed.
2. GitHub → the repository → Settings → Secrets and variables → Actions → `NPM_TOKEN`.
3. Push the tag `v0.1.0` and wait for the workflow "Publish".
4. Delete the secret and the token.

**Right before the second release** set up [trusted publishing](https://docs.npmjs.com/trusted-publishers): npmjs.com → the package → Settings → Trusted publishing → GitHub Actions, with organization `filmstills`, repository `filmstills-n8n`, workflow `publish.yml`, no environment, and direct `npm publish` allowed. No token is needed after that. npm drops a new trust that has not published anything within 2 days.

## Verification by n8n

1. `npx @n8n/scan-community-package @filmstills/n8n-nodes-filmstills` must pass. Before publishing, run it on the folder instead: `npx @n8n/scan-community-package ./`.
2. Submit the package at [creators.n8n.io/nodes](https://creators.n8n.io/nodes) and tick "I am an official representative of this integration". They look at the email domain, the npm scope, the GitHub organization and a page on filmstills.io that lists the package.
3. The review can take up to four weeks. Every new version is reviewed again. Once the node is verified, update "Installation" in the README: it can then be installed on n8n Cloud and from the nodes panel.

## Trying it in a real n8n

`npm run dev` opens n8n with the node at http://localhost:5678. The credential has a hidden field `baseUrl`; to work with a local site, create the credential through the n8n API or `n8n import:credentials` with `baseUrl` set.
