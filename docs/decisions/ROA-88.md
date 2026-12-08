# ROA-88: README passages on empty results, sun events and the store's limits

The change is in `README.md` only. Its acceptance tests are in `test/acceptance/ROA-88/`.

## 1. The Ocean Forecast on land is named in the empty results part

The list under "Empty results and stored data" gets an item for an Ocean Forecast on land. It says that MET answers with no time steps, that Simplified and Selected Fields output fail the item with "There is no ocean forecast for this location" instead of giving no items, and that Raw output gives one item holding MET's answer (R-OC-02, R-OUT-10). The message and its description are as the code raises them; the README does not change them.

## 2. The sun events example names Selected Fields

Step 6 says that Simplified or Selected Fields gives four items, and that Raw gives one item. The number of items is the same in both modes because `pickFields` keeps one item for each simplified item (R-SM-03).

## 3. The message for a removed body names its limits, and the limit of 200 URLs is stated

- The pause message "MET Norway allows this request again at <time>" is described for a body over 512 kB and for a body removed to keep the store within 20 bodies and 1 MB. Such a body keeps its timing (R-CA-12, R-CA-13), so the message gives the allowed time. The phrase "store limits" is no longer used there, because it did not say which limit was meant.
- Under "Limits of the store and of the rules" a list item says that timing is kept for at most 200 URLs, and that a request for a URL whose timing was removed under that limit is sent again even before its allowed time. No `If-Modified-Since` is sent for it, because its entry was removed.
- The order in which entries are removed is not given in the README, as the issue allows. The code removes entries without a body first, and among them the one received longest ago.

## Choices left open

- The item for the Ocean Forecast is a list item under "Empty results and stored data", not a separate heading, so the headings the tests read stay as they are.
- The 200-URL item is a list item of "Limits of the store and of the rules", as the issue suggests.
