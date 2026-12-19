package tracefold

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"reflect"
	"strings"
	"testing"
	"testing/iotest"
)

func TestAnalyze(t *testing.T) {
	// Equal p95 values exercise deterministic ordering. A client error
	// counts towards latency, but only 5xx contributes to the error count.
	input := `
{"method":"POST","route":"/cart","duration_ms":9.5,"status":500}
{"method":"GET","route":"/orders/:id","duration_ms":9.5,"status":404}
{"method":"GET","route":"/cart","duration_ms":0,"status":204}
{"method":"GET","route":"/cart","duration_ms":9.5,"status":200,"host":"app1"}
{"method":"GET","route":"/cart","duration_ms":2,"status":503}
{"method":"GET","route":"/slow","duration_ms":101,"status":200}`
	got, err := Analyze(strings.NewReader(input))
	if err != nil {
		t.Fatal(err)
	}
	want := Report{
		Metrics: Metrics{6, 2, 9.5, 101, 101, 101},
		Routes: []RouteStats{
			{"GET", "/slow", Metrics{1, 0, 101, 101, 101, 101}},
			{"GET", "/cart", Metrics{3, 1, 2, 9.5, 9.5, 9.5}},
			{"GET", "/orders/:id", Metrics{1, 0, 9.5, 9.5, 9.5, 9.5}},
			{"POST", "/cart", Metrics{1, 1, 9.5, 9.5, 9.5, 9.5}},
		},
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestInvalidInput(t *testing.T) {
	const record = `{"method":"GET","route":"/","duration_ms":2,"status":200}`
	for _, bad := range []string{
		"invalid", "{}", "null", record + record,
		strings.Replace(record, "GET", "", 1),
		strings.Replace(record, "/", "no slash", 1),
		strings.Replace(record, "200", "600", 1),
		strings.Replace(record, "200", "99", 1),
		strings.Replace(record, "200", "200.5", 1),
		strings.Replace(record, "2", "-1", 1),
		strings.Replace(record, "2", "null", 1),
		strings.Replace(record, "2", "1e1000", 1),
		strings.Replace(record, "duration_ms", "missing", 1),
	} {
		got, err := Analyze(strings.NewReader(record + "\r\n\r\n" + bad))
		if err == nil || !strings.HasPrefix(err.Error(), "line 3:") || got.Total != 0 {
			t.Errorf("expected line 3 error with no partial result for %q, got %+v and %v", bad, got, err)
		}
	}
	if _, err := Analyze(strings.NewReader(" \r\n\t")); err == nil {
		t.Error("accepted empty input")
	}
	if _, err := Analyze(iotest.ErrReader(io.ErrClosedPipe)); !errors.Is(err, io.ErrClosedPipe) {
		t.Errorf("lost input error: %v", err)
	}
}

func TestHundredThousand(t *testing.T) {
	var data bytes.Buffer
	for i := 100_000; i > 0; i-- {
		status := 200
		if i%50 == 0 {
			status = 503
		}
		fmt.Fprintf(&data, "{\"method\":\"GET\",\"route\":\"/example\",\"duration_ms\":%d,\"status\":%d}\n", i, status)
	}
	got, err := Analyze(&data)
	if err != nil {
		t.Fatal(err)
	}
	want := Metrics{100_000, 2_000, 50_000, 95_000, 99_000, 100_000}
	if got.Metrics != want || len(got.Routes) != 1 || got.Routes[0].Metrics != want {
		t.Fatalf("unexpected report: %+v", got)
	}
}
