package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"

	"github.com/MrNeBwa/MrNeBwa.github.io/tracefold"
)

func run(path string) error {
	file := os.Stdin
	if path != "" && path != "-" {
		var err error
		file, err = os.Open(path)
		if err != nil {
			return err
		}
		defer file.Close()
	}
	report, err := tracefold.Analyze(file)
	if err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(report)
}

func main() {
	flag.Usage = func() {
		fmt.Fprintln(os.Stderr, "Usage: tracefold [file.ndjson | -]\nRead HTTP logs from a file or stdin and write a JSON report to stdout.")
	}
	flag.Parse()
	if flag.NArg() > 1 {
		flag.Usage()
		os.Exit(2)
	}
	if err := run(flag.Arg(0)); err != nil {
		fmt.Fprintln(os.Stderr, "tracefold:", err)
		os.Exit(1)
	}
}
