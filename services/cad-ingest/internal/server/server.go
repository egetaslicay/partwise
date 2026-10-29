// Package server exposes the STEP parser over HTTP for the web app.
package server

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"time"

	"github.com/egetaslicay/partwise/services/cad-ingest/internal/assembly"
	"github.com/egetaslicay/partwise/services/cad-ingest/internal/step"
)

// MaxUpload caps request bodies. Product-structure-only exports are small;
// full B-rep files can be big, so this is generous but finite.
const MaxUpload = 64 << 20

type Server struct {
	log *slog.Logger
	mux *http.ServeMux
}

func New(log *slog.Logger) *Server {
	s := &Server{log: log, mux: http.NewServeMux()}
	s.mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	s.mux.HandleFunc("POST /v1/parse", s.parse)
	return s
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
	s.mux.ServeHTTP(rec, r)
	s.log.Info("request", "method", r.Method, "path", r.URL.Path, "status", rec.status, "ms", time.Since(start).Milliseconds())
}

type parseResponse struct {
	*assembly.Result
	ParseMs int64 `json:"parse_ms"`
}

func (s *Server) parse(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, MaxUpload))
	if err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeErr(w, http.StatusRequestEntityTooLarge, "file is larger than 64 MiB")
			return
		}
		writeErr(w, http.StatusBadRequest, "could not read body")
		return
	}
	if len(body) == 0 {
		writeErr(w, http.StatusBadRequest, "empty body: send the STEP file as the request body")
		return
	}
	start := time.Now()
	f, err := step.Parse(string(body))
	if err != nil {
		writeErr(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	res, err := assembly.Extract(f)
	if err != nil {
		writeErr(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, parseResponse{Result: res, ParseMs: time.Since(start).Milliseconds()})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}
