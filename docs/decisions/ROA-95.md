# ROA-95 decisions

- A manual run of the alert trigger that returns the example sample from the store touches the entry with `touchStored`, as the MET Norway Weather node does for a body it serves from the store. Only `usedAt` changes; the body, status, Last-Modified, fetchedAt, receivedAt, revalidatedAt and next allowed time stay as they were (R-CA-11).
- A manual run that is refused, with no stored body, serves nothing and changes no `usedAt`, as the issue leaves it out of scope.
- A manual run moves neither the stored ids nor the time of the last poll (R-TR-07). The change touches only the store's entry.
