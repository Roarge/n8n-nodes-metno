# ROA-91: README passages on refused contacts, request spacing and the terms

## Choices

- The list of refused contacts uses the lower-case form: each item begins with a lower-case letter, is one sentence, and ends with a comma, except the last, which ends with a full stop. The items read as the continuation of "The node stops before sending any request, and tells you which field to fix, when the Contact:". Semicolons are not used, as ROA-90 forbids them in the README.
- The email and web address refusals of the host characters are written as two items, because in an email address everything after the @ is the host, while in a web address `/`, `?` and `#` end the host and a port in digits is not part of it.
- The error's message and description are given after the list, with the description as its own paragraph, as the README already gave it.
- The spacing of requests is described per run of a node, with the executions at the same time kept as they were. Whether the requests of separate runs in one execution ought to be spaced is left open, as the issue asks, and the code and R-REQ-04 are unchanged.
