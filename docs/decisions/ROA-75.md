# ROA-75: operation values and an action label follow section 2

The change is in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`. Its acceptance tests are in `test/acceptance/ROA-75/`.

## 1. The values are renamed in place, with no alias

The values `getMany`, `sun` and `moon` become `getAll`, `getSunEvents` and `getMoonEvents`, as R-UI-01 lists them. The package is unpublished, so no saved workflow holds the old values and no alias is kept. Every list of operations that a parameter shows under (`displayOptions`, and the Output list) uses the new values.

## 2. The sun and moon helper keeps its names

`simplifySunMoon` and `SunMoonOperation` still take `'sun'` or `'moon'`, because they name the product (`/sunrise/3.0/sun` or `/moon`) and the items, not the operation. The node maps `getMoonEvents` to `'moon'` and every other value to `'sun'`, so the request path (R-SM-01) and the items are unchanged.

## 3. Ocean Forecast label

The action label of Ocean Forecast Get becomes "Get an ocean forecast for a point at sea", as section 2 gives. Its description is unchanged.
