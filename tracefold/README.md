# Tracefold

A Go CLI and browser tool for inspecting HTTP latency by route. The CLI and
WebAssembly build use the same analyzer. You can try the [interactive version](https://nebwa.me/tracefold/)
without installing Go. Browser analysis runs in a local worker and never uploads logs.

## Input and output

Supply UTF-8 NDJSON with one request per line. Use route templates rather than raw
URLs, so request IDs and query strings do not create separate groups.

```json
{"method":"GET","route":"/orders/:id","status":200,"duration_ms":8.4}
{"method":"GET","route":"/orders/:id","status":503,"duration_ms":380}
```

All four fields are required. The method must be nonempty and the route must
start with a slash. Neither can contain whitespace. Status is an integer from
100 through 599. Duration is a nonnegative number. Blank lines and extra fields
are ignored. The first malformed record fails the report with a line number.

Each report includes total requests, server errors (5xx), p50, p95, p99 and max
latency in milliseconds, overall and for each method and route pair. Routes
are ordered by descending p95, then method and path. Percentiles use the
nearest rank, so p95 is the sample at one-based position ceil(0.95 × N).
The analyzer stores durations for exact percentiles, using O(N) space and
O(N log N) time. For very large logs, prefilter by time window or use a
streaming histogram if an approximation is acceptable.

## Run locally

From this directory with Go 1.23 or newer:

```sh
go run ./cmd/tracefold sample.ndjson
cat sample.ndjson | go run ./cmd/tracefold
go test ./... -v
go vet ./...
```

The test TestHundredThousand verifies all percentiles, totals and 5xx counts
against a known synthetic distribution. Run make test to include the race detector.

## Rebuild the website

Run make wasm with Go 1.24 or newer. It builds tracefold.wasm and copies
the matching wasm_exec.js runtime from Go (see Go-LICENSE.txt). From the
repository root, serve the portfolio with python3 -m http.server 8000 --bind 127.0.0.1
and open http://127.0.0.1:8000/tracefold/ in a browser. The browser build has a
16 MiB input limit. The CLI has no fixed input size limit.
