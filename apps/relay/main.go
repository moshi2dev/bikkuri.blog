package main

import (
	"log"
	"net/http"
	"time"

	"github.com/fiatjaf/khatru"
)

func main() {
	mux := http.NewServeMux()
	mux.Handle("/{$}", khatru.NewRelay())

	server := &http.Server{
		Addr:              "127.0.0.1:8080",
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}
	log.Fatal(server.ListenAndServe())
}
