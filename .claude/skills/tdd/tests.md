# Good and bad tests

The examples use Vitest, as this repository does. `runNode` stands for whatever helper the tests of the area already use to run the node with parameters, a credential and a recorded response.

## Good tests

**At the node's seam**: run the node as n8n would and look at what it returns.

```typescript
// GOOD: checks behaviour a workflow sees
it('gives each Forecast item the expiry time MET sent', async () => {
	const items = await runNode({ resource: 'forecast', latitude: 60.3913, longitude: 5.3221 }, 'locationforecast/complete-bergen');
	expect(items[0].json.source.expires).toBe('2026-12-03T21:19:54Z');
});
```

What these have in common:

- They check behaviour a user of the node cares about
- They use the public interface only
- They survive internal refactors
- The name says what, not how
- One logical assertion per test

## Bad tests

**Tests of implementation detail**: tied to the internal structure.

```typescript
// BAD: checks how, not what
it('calls buildSource once', async () => {
	const spy = vi.spyOn(sourceModule, 'buildSource');
	await runNode(params, recording);
	expect(spy).toHaveBeenCalledTimes(1);
});
```

Warning signs:

- Mocking the package's own modules
- Testing functions that are not exported for use
- Asserting on call counts or call order
- The test breaks on a refactor that keeps behaviour
- The name describes how, not what
- Checking through something other than the interface

```typescript
// BAD: checks the request built inside instead of the result
it('builds the request with four decimals', async () => {
	const request = buildRequestOptions({ latitude: 60.391_345 });
	expect(request.qs.lat).toBe(60.3913);
});

// GOOD: checks what reaches MET, through the node
it('sends latitude with four decimals', async () => {
	const sent = await runNodeAndCaptureRequest({ latitude: 60.391_345 });
	expect(new URL(sent.url).searchParams.get('lat')).toBe('60.3913');
});
```

**Tautological tests**: the expected value repeats the implementation, so the test passes by construction.

```typescript
// BAD: expected value computed the way the code computes it
it('rounds to four decimals', () => {
	const x = 60.391_345;
	expect(roundCoordinate(x)).toBe(Math.round(x * 10_000) / 10_000);
});

// GOOD: expected value is an independent literal
it('rounds to four decimals', () => {
	expect(roundCoordinate(60.391_345)).toBe(60.3913);
});
```

Where the specification gives the rounding rule or a worked example, take the literal from there and name the requirement id in the test.
