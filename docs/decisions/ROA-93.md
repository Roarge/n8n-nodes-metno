# ROA-93 decisions

- The trigger keeps its pause and its holds in its own static data, as ROA-28 keeps them for the MET Norway Weather node. A 429 or a 502, 503 or 504 from the trigger therefore never pauses or holds the weather node, nor the other way round. The pause and the holds are recorded by one function shared by the poll and the manual run, `recordOverload`, which runs on the answer before any error is thrown.
- A poll during the pause returns nothing and throws nothing. This also covers a feed URL with no stored answer, which the issue leaves open; the poll sends no request and emits nothing, and raises no input error.
- A manual run during the pause or before the example URL's next allowed time returns the stored sample when the URL has a body. A URL held with no body, which a 502, 503 or 504 creates, is refused with "MET Norway allows this request again at <time>". When both a pause and a hold apply and there is no body, the pause message is given, as the MET Norway Weather node gives it.
- A hold keeps the later of the existing next allowed time and the answer's time plus 60 seconds, so a hold never shortens a stored timing (R-ER-14).
