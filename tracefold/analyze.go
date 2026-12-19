// Package tracefold computes exact latency percentiles from HTTP request logs.
package tracefold

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

type Metrics struct {
	Total  int     `json:"total"`
	Errors int     `json:"errors"` // HTTP 5xx responses
	P50    float64 `json:"p50_ms"`
	P95    float64 `json:"p95_ms"`
	P99    float64 `json:"p99_ms"`
	Max    float64 `json:"max_ms"`
}

type RouteStats struct {
	Method string `json:"method"`
	Route  string `json:"route"`
	Metrics
}

type Report struct {
	Metrics
	Routes []RouteStats `json:"routes"`
}

type request struct {
	Method   string   `json:"method"`
	Route    string   `json:"route"`
	Status   int      `json:"status"`
	Duration *float64 `json:"duration_ms"` // distinguish zero from null or missing
}

func (r request) validate() error {
	switch {
	case r.Method == "" || strings.IndexFunc(r.Method, unicode.IsSpace) >= 0:
		return errors.New("expected an HTTP method")
	case !strings.HasPrefix(r.Route, "/") || strings.IndexFunc(r.Route, unicode.IsSpace) >= 0:
		return errors.New("expected a route template beginning with /")
	case r.Status < 100 || r.Status > 599:
		return errors.New("status must be between 100 and 599")
	case r.Duration == nil || *r.Duration < 0:
		return errors.New("duration_ms must be a non-negative number")
	}
	return nil
}

type samples struct {
	ms     []float64
	errors int
}

func (s *samples) add(r request) {
	s.ms = append(s.ms, *r.Duration)
	if r.Status >= 500 {
		s.errors++
	}
}

func (s *samples) summarize() Metrics {
	slices.Sort(s.ms)
	n := len(s.ms)
	// Nearest rank is one-based. Convert to a zero-based index after rounding.
	percentile := func(p int64) float64 {
		return s.ms[(p*int64(n)-1)/100]
	}
	return Metrics{Total: n, Errors: s.errors, P50: percentile(50),
		P95: percentile(95), P99: percentile(99), Max: s.ms[n-1]}
}

// Analyze reads NDJSON, retaining latency samples but no raw log lines.
// A malformed record fails the entire report so bad inputs never bias totals.
func Analyze(input io.Reader) (Report, error) {
	type key struct{ method, route string }
	groups := make(map[key]*samples)
	var all samples
	scanner := bufio.NewScanner(input)
	scanner.Buffer(nil, math.MaxInt)
	line := 0
	for scanner.Scan() {
		line++
		data := bytes.TrimSpace(scanner.Bytes())
		if len(data) == 0 {
			continue
		}
		if !utf8.Valid(data) {
			return Report{}, fmt.Errorf("line %d: invalid UTF-8", line)
		}
		var r request
		if err := json.Unmarshal(data, &r); err != nil {
			return Report{}, fmt.Errorf("line %d: %w", line, err)
		}
		if err := r.validate(); err != nil {
			return Report{}, fmt.Errorf("line %d: %w", line, err)
		}
		k := key{r.Method, r.Route}
		group := groups[k]
		if group == nil {
			group = new(samples)
			groups[k] = group
		}
		group.add(r)
		all.add(r)
	}
	if err := scanner.Err(); err != nil {
		return Report{}, fmt.Errorf("reading log: %w", err)
	}
	if len(all.ms) == 0 {
		return Report{}, errors.New("no requests found")
	}

	out := Report{Metrics: all.summarize(), Routes: make([]RouteStats, 0, len(groups))}
	for k, group := range groups {
		out.Routes = append(out.Routes, RouteStats{Method: k.method, Route: k.route, Metrics: group.summarize()})
	}
	slices.SortFunc(out.Routes, func(a, b RouteStats) int {
		switch {
		case a.P95 > b.P95:
			return -1
		case a.P95 < b.P95:
			return 1
		case a.Method != b.Method:
			return strings.Compare(a.Method, b.Method)
		default:
			return strings.Compare(a.Route, b.Route)
		}
	})
	return out, nil
}
