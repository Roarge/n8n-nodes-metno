> **About this repository.** This is not a real community node project. It is an experiment, set up to look like a production project so that coding agents run by an n8n workflow would build the node from Linear issues as they would on real work. The package was never published on npm. How the experiment was run and what it found are in [Roarge/agentic-lab](https://github.com/Roarge/agentic-lab).
>
> Everything below the line is the README exactly as the agents saw it.

---

# n8n-nodes-metno

An [n8n](https://n8n.io) community node package for the [MET Norway Weather API](https://api.met.no), the free weather data service of the Norwegian Meteorological Institute (MET Norway).

It holds two nodes and one credential:

- **MET Norway Weather**, an action node with resources such as Forecast, Nowcast, Sun and Moon, Ocean Forecast, Tide, Text Forecast, Air Quality, Subseasonal Forecast and Weather Alert.
- **MET Norway Weather Alert Trigger**, a polling trigger that starts a workflow when MET Norway issues a new weather alert.
- **MET Norway Weather API**, the credential that holds your Contact (see below).

**Status: not yet published on npm.** The package is under development. See [CHANGELOG.md](CHANGELOG.md) for what it contains.

This package is not made by or endorsed by MET Norway, Yr or NRK. It is a third-party client for MET Norway's public API.

## Before you run the node: the Contact

MET Norway needs a way to reach the operator of every client that uses its API. If it cannot contact you, it may block your client without warning, and then every workflow that uses the node stops working. For this reason the MET Norway Weather API credential has one required field, **Contact**, which starts empty. The package contains no contact of its own. Each n8n installation has its own operator, so each operator enters their own.

The node sends the Contact in every request, in the User-Agent header as `n8n-nodes-metno/<version> <contact>`. MET reaches you through the Contact. MET also logs the IP address of your n8n server and the coordinates you request.

**What to enter.** MET accepts:

- an email address, or
- a web address with contact details, such as a website or a repository link.

A non-personal address is preferred, such as a team mailbox, a project website or a project repository, so that the contact does not depend on one person leaving the team.

**What the node refuses.** The node stops before sending any request, and tells you which field to fix, when the Contact:

- is longer than 200 characters, or has control characters, such as a line break,
- is empty once the spaces around it are removed,
- has no `http://` or `https://`, holds an @ and so is read as an email address, and has more than one @,
- is an email address with nothing before the @, such as `@team.org`,
- has no host, such as `ops@` or `https://`,
- has an email address or web address whose host has no dot, such as `ops@localdomain`, since the host must contain a dot,
- has an email address whose host, everything after the @, has white space or one of the characters `/`, `\`, `?`, `#`, `@`, `:`, `[` and `]`, such as `ops@team.org/contact`,
- has a web address whose host has white space, a `\`, a `[`, a `]` or a `:` with anything but digits or nothing after it, such as `https://team.org:abc`, since only a `:` at the end of the host with digits or nothing after it, the port, is left out of the host, so `https://team.org:8080` and `https://team.org:` are accepted,
- has a host that begins with a dot or has two dots in a row, such as `ops@team..org`,
- is one of MET's own example contacts (`acmeweathersite.com`, `support@acmeweathersite.com` or `github.com/acmeweatherapp`),
- contains `MyTestApp` or `mozilla` anywhere,
- is one of the generic client names MET bans, `okhttp`, `dalvik`, `fhttp` or `java`, on its own or followed by `/`,
- has a reserved host, such as `example.com` (and `example.net`, `example.org`, and their subdomains), `localhost`, or a name ending in `.example`, `.test`, `.invalid` or `.localhost`.

With no credential selected, the node stops in the same way. MET's example contacts are compared with the whole Contact as written, in any letter case, so a dot at the end does not make one of them. The generic client names are refused in any letter case, and so are `MyTestApp` and `mozilla`. One dot at the end of a host is dropped before the checks of the host, the check of reserved hosts among them, so `ops@team.org.` is accepted and `ops@example.com.` is refused. Each refusal stops the node with the input error `The Contact in the MET Norway Weather API credential cannot be used`, and the node tells you which field to fix with this description:

Enter an email address or a web address where MET Norway can reach whoever runs this n8n instance.

## Terms of service

MET Norway's terms of service apply to every use of the node. They must be read, understood and accepted by a human in authority before the node is used. Read them at [api.met.no/doc/TermsOfService](https://api.met.no/doc/TermsOfService). The terms say:

> The Terms of Service constitute a legally binding agreement which must be read, understood and accepted by a human in authority before using our service.

The node follows the traffic rules on your behalf, as described below, but it cannot make you follow them outside the node. A request sent to MET Norway by other means, such as n8n's HTTP Request node, goes through none of the node's store, minimum intervals, pauses or spacing of requests, and MET's terms apply to it as well.

## What the node does on your behalf

### Stored responses

Each node keeps the last responses it received in its workflow static data. Before it asks MET Norway again, it checks the store. If the stored response is still within its allowed time, the node returns it instead of asking MET too early, and the item carries `source.fromStore` set to `true`. Items that come from the store are marked this way, and items the node fetched fresh carry `source.fromStore` set to `false`.

When it does ask again, the node sends `If-Modified-Since` with the exact `Last-Modified` value it stored. If MET answers `304 Not Modified`, the node keeps the stored body and returns it, marked as from the store. A stored CAP alert file is reused without asking MET again, because CAP files do not change once issued.

### Minimum intervals

The node never asks again before the time in MET's `Expires` header. It also waits at least these times before it asks the same request again:

- **5 minutes** for any request.
- **30 minutes** for Forecast in the Nordic area.
- **3 hours** for Forecast elsewhere.
- **10 minutes** for Weather Alert Get Many and Get Examples.

The Nordic area is approximated by two boxes, see the known limits below.

### Pauses after errors

- After a **429** (too many requests), the node pauses all of its requests for **10 minutes**. During the pause it sends nothing and returns stored responses where it has them. Where it has none, the item stops with the message `Requests to MET Norway are paused until <time>`. Here `<time>` is the moment the pause ends, in UTC, in the form `YYYY-MM-DDTHH:MM:SSZ`, such as `2026-12-08T10:15:00Z`.
- A request repeated before its own allowed time, when the node holds no stored body for it, stops the item with the message `MET Norway allows this request again at <time>`. Here `<time>` is the moment the request is allowed again, in UTC, in the form `YYYY-MM-DDTHH:MM:SSZ`, such as `2026-12-08T10:15:00Z`. This happens, for example, within 60 seconds of a 502, 503 or 504, and for a body that was not stored because it was over 512 kB, or was removed to keep the store within 20 bodies and 1 MB. A body removed that way keeps its timing, so the message gives the time the request is allowed again.
- After a **502**, **503** or **504**, the node does not ask for the same request again for at least **60 seconds**.
- After a **403**, the node sets no pause, because you may correct the Contact and try again. It does stop sending requests in that run, and any remaining items fail with the same error.

### Size limits

- No body over **512 kB** is stored.
- The node holds at most **20 bodies** and **1 MB** of stored responses per node. When it needs room, it removes the least recently used first, and CAP files last.
- The node keeps timing data for up to **200 requests** (URLs), even when it holds no body for them.

### Limits of the store and of the rules

- **Timing is kept for at most 200 URLs, and a request for a URL whose timing was removed under that limit is sent again even before its allowed time.** Once more than 200 URLs have timing, the node removes whole entries, those without a body first. For such a URL no `If-Modified-Since` is sent either, so the node asks for the response again in full.
- **Two nodes asking for the same data each send their own request.** The store belongs to one workflow node.
- **It is not yet confirmed whether manual runs save static data.** If only production executions save it, a manual run may start with an empty store and ask MET again.
- **The Nordic area is approximated by two boxes.** MET publishes the Nordic region only as a map. The boxes give the 3-hour interval to the southernmost part of Denmark, the Faroe Islands, Iceland and Svalbard, which MET counts as Nordic, and the 30-minute interval to part of Russian Karelia.
- **MET does not state how its limit of 20 requests a second applies to a package shared by many installations.** A node sends the requests of one run one at a time, at least 200 ms apart. Within one execution, two MET Norway Weather nodes each keep their own spacing, and so does each run of a node that runs several times, such as a node inside a loop, so nothing holds the requests of one run 200 ms from those of another. Executions of the node that run at the same time each keep their own spacing, so their requests are not spaced from each other. Other installations of the package can still add up.

### Empty results and stored data

A run can return stored data, or no items at all:

- Stored data is returned when a request is repeated before its allowed time, as described above.
- No items are returned for an empty answer, such as a 204 or an empty body.
- In Simplified and in Selected Fields output, a response with no features or time steps gives no items. Weather alerts, for example, give no items in Simplified and in Selected Fields output when no alert is active. Raw output gives one item holding MET's answer.
- An Ocean Forecast for a point on land is the exception. MET answers with no time steps, and in Simplified and in Selected Fields output the item fails with the input error `There is no ocean forecast for this location`, with a description advising a point at sea or nearer the coast, instead of giving no items. Raw output gives one item holding MET's answer.

To keep a workflow going when there are no items, turn on n8n's **Always Output Data** setting in the node's Settings tab. See the examples below.

## Schedules and retries

- **Do not schedule runs on the hour.** MET advises against requests at the start of the hour, which many schedules share. Add a few random minutes to the schedule, so that runs do not start at the same time as everyone else's.
- **Do not combine n8n's Retry On Fail with short waits.** A request that fails is sent again at once, which adds traffic MET may refuse. If you use Retry On Fail, leave a long wait between tries, and remember that the node already waits after 429, 502, 503 and 504 responses as described above.
- **The alert trigger sends at most one request every 10 minutes**, whatever poll interval you set. A shorter poll interval gives no more requests than 10 minutes do.
- **Filter alert requests.** MET describes the alert feed as rather slow and costly to produce. Set a filter on Weather Alert Get Many and on the MET Norway Weather Alert Trigger, such as County, Latitude and Longitude or Geographic Domain, so that the feed is asked for only the alerts you need.

## Usage

### Example: a forecast for a location

1. Add the node **MET Norway Weather**.
2. Set **Resource** to **Forecast** and **Operation** to **Get** (action label "Get a forecast for a location").
3. Set **Latitude** to `60.3913` and **Longitude** to `5.3221`, decimal degrees. Altitude is optional.
4. Set **Detail** to **Compact** (the default) or **Complete**.
5. Leave **Output** on **Simplified** to get one item per time step, with values named such as `air_temperature` and `next_6_hours_precipitation_amount`. Choose **Raw** to get MET's answer unchanged as `data`.

### Example: a weather alert trigger

1. Add the node **MET Norway Weather Alert Trigger** and select the MET Norway Weather API credential.
2. Set the **County** to a county code, for example `46` for Vestland, or set a **Geographic Domain** or a **Latitude** and **Longitude**. This is the filter MET asks for. Leave it empty only if you need every alert in Norway.
3. On its first poll the trigger only remembers the alerts that are active. Turn on **Include Alerts Active at Start** if you want those alerts to start the workflow as well.
4. Set the poll interval you need. The trigger sends at most one request every 10 minutes, whatever interval you set.
5. A poll that finds new alerts starts the workflow once, with one item for each new alert.

### Example: sun events for a location

1. Add the node **MET Norway Weather**.
2. Set **Resource** to **Sun and Moon** and **Operation** to **Get Sun Events** (action label "Get sun events for a location and date"). For moon events, choose **Get Moon Events** (action label "Get moon events for a location and date").
3. Set **Latitude** and **Longitude** as in the forecast example.
4. Set **Date** to a day in the form `YYYY-MM-DD`, such as `2026-12-08`. Leave it empty and the request does not send a date.
5. Set **Offset** to the time zone in which MET gives the event times, such as `+01:00`. Leave it empty and the request does not send an offset.
6. With Output left on Simplified, or set to Selected Fields, each request gives four items, `sunrise`, `sunset`, `solarnoon` and `solarmidnight` (or `moonrise`, `moonset`, `high_moon` and `low_moon`). With Output set to Raw, each request gives one item holding MET's answer.

### Empty results

If the workflow stops when MET has nothing to return, for example when no alert is active, open the node's Settings tab and turn on **Always Output Data**. The node then passes one empty item on, and the rest of the workflow runs.

## Output and attribution

Every item carries a `source` object:

- `source.attribution`: "Data from MET Norway".
- `source.licenceUrl`: the licence page of MET Norway's data, `https://api.met.no/license_data.html`.
- `source.fetchedAt`, `source.revalidatedAt`, `source.expires`, `source.lastModified`: the times of the response, in ISO 8601 UTC.
- `source.fromStore`: `true` when the item comes from the store, `false` when the node fetched it.
- `source.product`: the MET product the item comes from.
- `source.derived` and `source.derivedNote`: present only when the item holds a derived field.

Two fields are **derived fields**. The package computes them from MET's data, so they are not the responsibility of MET Norway:

- `timeUtc` for Sun and Moon items, the same instant as `time` in UTC. It is listed in `source.derived`.
- `snapped` for Ocean Forecast items, `true` when MET moved the point to the nearest sea point. It is listed in `source.derived`.

## Licence and credit

Data from MET Norway. MET Norway publishes its data under the [Norwegian Licence for Open Government Data (NLOD) 2.0](https://data.norge.no/nlod/en/2.0) and under [Creative Commons 4.0 BY International](https://creativecommons.org/licenses/by/4.0/). When you publish results based on this data, credit MET Norway as the source, for example with "Data from MET Norway". See MET Norway's [licence page](https://api.met.no/doc/License) and [terms of service](https://api.met.no/doc/TermsOfService).

This package is not made by or endorsed by MET Norway, Yr or NRK.

The code in this repository is licensed under the [MIT licence](LICENSE).

## Development

You need Node.js 24 (see `.nvmrc`).

```sh
npm ci
npm run check
```

`npm run check` runs lint (the n8n linter), the TypeScript type check, the build and all tests. `scripts/check.sh` does the same and installs dependencies from the lockfile first when needed. Tests never call the live API.

Contributors start with [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md).
