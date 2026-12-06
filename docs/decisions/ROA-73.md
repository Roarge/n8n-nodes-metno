# ROA-73: an error raised while reading a parameter keeps its description

Date: 2026-12-06

With Continue On Fail off, the `catch` of the parameter checks in `execute` used to pass every error to `refusalOf`, which rebuilt anything that was not a `NodeOperationError` as a new `NodeOperationError` from its message. An `ExpressionError` raised by n8n while reading a parameter lost its class, description, context, cause and stack that way. The `catch` now records the caught error, and the error is thrown unchanged after the `try` statement when Continue On Fail is off (R-ER-11).

## 1. The error that stops the node

With Continue On Fail off the caught error is thrown as it was raised, with no wrapping and no copy. The node's own refusals, such as a Latitude of 91, are thrown unchanged too, and their messages and classes stay as they were.

The throw sits after the `try` statement, not inside its `catch` clause, because the n8n linter rule `require-node-api-error` reports a `throw` of a catch parameter, which is the very rethrow this issue asks for. The rule is not disabled. The error is stored in a variable and thrown from there, so the object thrown is the one caught. `path` starts as an empty text only so that the type check accepts the code after the `try`; the error path never reads it.

## 2. The error item under Continue On Fail

Under Continue On Fail `refusalOf` still builds the error item, so the item keeps `{ "error": <message> }` paired with its input item, as ROA-71 set it. The item uses the message of the error as before. The error object itself is not changed.
