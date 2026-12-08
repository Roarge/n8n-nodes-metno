# ROA-78: a non-JSON body is unreadable whatever its content type

- The transport reads the body of a JSON operation as JSON whatever its content type, and flags the answer as unreadable when a non-empty body does not parse. Reason: R-ER-09 names a body that is not valid JSON for a JSON product, and the content type does not change that.
- Tide and Weather Alert Get (CAP XML) are not JSON operations. The node passes `expectJson` as false for them, so their bodies keep the old rule: read as JSON only with an `application/json` content type. Their behaviour is unchanged.
- A body of a JSON operation that is valid JSON but comes with another content type is now parsed and used, rather than passed on as text. The issue leaves this case out of scope; parsing it is the same rule as for `application/json`.
- The unreadable answer is returned before the answer is stored, so it is never kept (R-CA-11). An HTML body is still refused first under R-ER-08.
