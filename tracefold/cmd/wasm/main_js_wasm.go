package main

import (
	"encoding/json"
	"strings"
	"syscall/js"

	"github.com/MrNeBwa/MrNeBwa.github.io/tracefold"
)

func analyze(_ js.Value, args []js.Value) any {
	if len(args) != 1 || args[0].Type() != js.TypeString {
		return `{"error":"expected log text"}`
	}
	const limit = 16 << 20
	const oversized = `{"error":"browser input exceeds 16 MiB"}`
	// Check UTF-16 length before copying a potentially huge JS string into Go.
	if js.Global().Get("Object").Invoke(args[0]).Length() > limit {
		return oversized
	}
	text := args[0].String()
	if len(text) > limit {
		return oversized
	}
	report, err := tracefold.Analyze(strings.NewReader(text))
	if err != nil {
		data, _ := json.Marshal(map[string]string{"error": err.Error()})
		return string(data)
	}
	data, err := json.Marshal(report)
	if err != nil {
		return `{"error":"could not encode report"}`
	}
	return string(data)
}

func main() {
	js.Global().Set("tracefoldAnalyze", js.FuncOf(analyze))
	select {}
}
