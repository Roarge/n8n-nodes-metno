# ROA-77: an empty Tide answer gives no items

- The Tide table check is skipped for an empty body, so a 204 or an empty 200 gives no items in Simplified, Raw and Selected Fields, with Continue On Fail on or off (R-OUT-10). The check is the same one the CAP check uses for an empty body. Reason: an empty body holds no table, and R-ER-09 covers only a non-empty 200 or 203 body, so a 204 must not get its message.
- A non-empty Tide body with no readable table still gives the unreadable-response error (R-TD-05, R-ER-09), unchanged.
- The empty answer is still stored, as before. What the store keeps after an empty answer is outside this issue.
