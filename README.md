# n8n-nodes-metno

An [n8n](https://n8n.io) community node package for the [MET Norway Weather API](https://api.met.no), the free weather data service of the Norwegian Meteorological Institute.

**Status: under development. The package is not published on npm yet and contains no node so far.** Nodes are added one issue at a time. See [CHANGELOG.md](CHANGELOG.md) for what exists.

## What it will do

The aim is a node that fetches MET Norway weather data, such as location forecasts, into n8n workflows while following MET Norway's terms of service on your behalf: an identifying User-Agent from your own credentials, HTTPS, coordinates limited to four decimals, and caching that respects the `Expires` and `Last-Modified` headers. The package is built to the standard n8n requires for verified community nodes, with no run-time dependencies.

Forecasts of road ground conditions and of icing are out of scope.

## Data licence and attribution

Data from MET Norway. MET Norway publishes its data under the [Norwegian Licence for Open Government Data (NLOD) 2.0](https://data.norge.no/nlod/en/2.0) and [Creative Commons 4.0 BY International](https://creativecommons.org/licenses/by/4.0/). When you publish results based on this data, credit MET Norway as the source, for example with "Data from MET Norway". See MET Norway's [licence page](https://api.met.no/doc/License) and [terms of service](https://api.met.no/doc/TermsOfService).

This package is not made by, or endorsed by, MET Norway, Yr or NRK.

The code in this repository is licensed under the [MIT licence](LICENSE).

## Development

You need Node.js 24 (see `.nvmrc`).

```sh
npm ci
npm run check
```

`npm run check` runs lint (the n8n linter), the TypeScript type check, the build and all tests. `scripts/check.sh` does the same and installs dependencies from the lockfile first when needed. Tests never call the live API.

Contributors start with [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md).
