package bootstrap

import (
	"context"
	"errors"
	"fmt"
	"log"
	"log/slog"
	"net/http"
	"time"

	"sbminimalistics.com/cctv-visionfusion/internal/config"
)

func WireAPIServer(ctx context.Context, handler http.Handler) {
	srv := &http.Server{
		Addr:         fmt.Sprintf(":%d", config.Config.API.Port),
		Handler:      handler,
		ReadTimeout:  5 * time.Second,
		WriteTimeout: 5 * time.Second,
	}

	go func() {
		<-ctx.Done()
		slog.Info("shutdown signal received, closing API server...")

		// 3-second deadline for in-flight requests to finish
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()

		srv.Shutdown(shutdownCtx)
	}()

	// blocks the current worker goroutine until the server stops or crashes
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("API server failed to listen: %v", err)
	}

	slog.Info("API server worker clean exit")
}
