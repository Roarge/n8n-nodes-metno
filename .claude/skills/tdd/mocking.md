# What to replace in a test

Replace only at the edges of the system:

- The MET API. Tests answer with a recorded response from `test/fixtures/`, served with the status and headers its `.meta.json` gives. A test never reaches the network, and the guard fails one that tries.
- Time. Where behaviour depends on the clock (`Expires`, `fetchedAt`), pin it in the test.
- n8n's runtime. The node gets an `IExecuteFunctions` stand-in that gives parameters, credentials and the request helper, as the existing tests build it.

Do not replace:

- The package's own modules under `nodes/` and `credentials/`
- Functions that the module under test calls internally
- Anything this repository controls

## Designing for replacement

At the edges, keep the interface easy to stand in for:

**1. Take dependencies in, do not create them**

The node gets everything from n8n: parameters through `this.getNodeParameter`, the credential through n8n, and requests through `this.helpers.httpRequestWithAuthentication`. A module that needs the clock or the request helper takes it as an argument, so a test can pass its own.

```typescript
// Easy to test
export async function fetchForecast(request: RequestHelper, location: Location): Promise<Forecast> {
	return parse(await request({ url: forecastUrl(location) }));
}

// Hard to test
export async function fetchForecast(location: Location): Promise<Forecast> {
	const response = await fetch(forecastUrl(location));
	return parse(await response.json());
}
```

The second form also breaks the package's rules: node code uses n8n's request helpers and no other way to the network.

**2. One function for each kind of request**

A function for each MET product keeps each stand-in to one response shape and shows which recordings a test uses:

```typescript
// GOOD: each request has its own function
const met = {
	forecast: (location) => request({ url: `/weatherapi/locationforecast/2.0/complete`, qs: location }),
	nowcast: (location) => request({ url: `/weatherapi/nowcast/2.0/complete`, qs: location }),
};

// BAD: one generic function, so the stand-in needs branches
const met = {
	get: (path, qs) => request({ url: path, qs }),
};
```
