.PHONY: wasm test

wasm:
	GOOS=js GOARCH=wasm CGO_ENABLED=0 go build -trimpath -buildvcs=false -ldflags="-s -w -buildid=" -o tracefold.wasm ./cmd/wasm
	cp "$$(go env GOROOT)/lib/wasm/wasm_exec.js" wasm_exec.js
	chmod 644 tracefold.wasm

test:
	go test -race ./...
	go vet ./...
