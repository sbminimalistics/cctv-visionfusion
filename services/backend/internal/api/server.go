package api

import (
	"net/http"

	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
	"sbminimalistics.com/cctv-visionfusion/internal/api/downloader"
	"sbminimalistics.com/cctv-visionfusion/internal/services"
)

func healthHandler(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
	res := []byte("ok")
	w.Write(res)
}

func v1Router(download *services.DownloadLinkService) http.Handler {
	v1Mux := http.NewServeMux()

	v1Mux.Handle("/links/", http.StripPrefix("/links", downloader.LinksRouter(download)))
	v1Mux.HandleFunc("GET /health", healthHandler)

	return v1Mux
}

func CreateServer(download *services.DownloadLinkService) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("/v1/", http.StripPrefix("/v1", v1Router(download)))

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "Not Found", http.StatusNotFound)
	})

	otelHandler := otelhttp.NewHandler(
		otelhttp.RouteMiddleware(mux),
		"http-server",
		otelhttp.WithSpanNameFormatter(func(_ string, r *http.Request) string {
			return r.Method + " " + r.URL.Path
		}),
	)

	return otelHandler
}
