# ROA-72: an empty body is passed on as empty

Date: 2026-12-06

MET answers a conditional request with a 304 whose body is empty and whose headers still say `content-encoding: gzip`. A 200 with an empty body and a content encoding does the same. `decode` in `nodes/MetNorwayWeather/transport.ts` passed those zero bytes to `DecompressionStream`, which throws, so the execution stopped. The fix is in `decode`: an empty body is returned as it is, whatever its Content-Encoding says (R-REQ-02).

## 1. Where the check sits

The check is the first thing `decode` does, before the encoding is looked at. So an unsupported encoding on an empty body is not refused either. The issue asks that an empty body have nothing to decode, whatever its encoding says, so this follows it.

## 2. What is not changed

A body with bytes that do not inflate still throws out of `execute`, as the issue leaves it out of scope and counts it as unreadable under R-ER-09. The request is still outside the error-item handling, which is ROA-32.
