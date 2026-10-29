package server

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func newTest(t *testing.T) *httptest.Server {
	srv := httptest.NewServer(New(slog.New(slog.NewTextHandler(io.Discard, nil))))
	t.Cleanup(srv.Close)
	return srv
}

func TestParseSample(t *testing.T) {
	srv := newTest(t)
	f, err := os.Open("../../testdata/front_suspension_sw.step")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	resp, err := http.Post(srv.URL+"/v1/parse", "application/step", f)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Fatalf("status %d", resp.StatusCode)
	}
	var out struct {
		Roots []struct {
			PartNumber string `json:"part_number"`
		} `json:"roots"`
		Warnings []string `json:"warnings"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	if len(out.Roots) != 1 || out.Roots[0].PartNumber != "C1-3100" {
		t.Fatalf("roots = %+v", out.Roots)
	}
	if out.Warnings == nil {
		t.Error("warnings should encode as [] not null")
	}
}

func TestParseErrors(t *testing.T) {
	srv := newTest(t)
	cases := []struct {
		body string
		code int
	}{
		{"", 400},
		{"not a step file", 422},
		{"ISO-10303-21;HEADER;ENDSEC;DATA;ENDSEC;END-ISO-10303-21;", 422},
	}
	for _, c := range cases {
		resp, err := http.Post(srv.URL+"/v1/parse", "application/step", strings.NewReader(c.body))
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != c.code {
			t.Errorf("body %q: status %d, want %d", c.body, resp.StatusCode, c.code)
		}
	}
}

func TestHealthAndMethod(t *testing.T) {
	srv := newTest(t)
	resp, _ := http.Get(srv.URL + "/healthz")
	resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Errorf("healthz %d", resp.StatusCode)
	}
	resp, _ = http.Get(srv.URL + "/v1/parse")
	resp.Body.Close()
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Errorf("GET /v1/parse %d", resp.StatusCode)
	}
}
