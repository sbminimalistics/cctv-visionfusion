package downloader

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"

	"github.com/google/uuid"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
	"sbminimalistics.com/cctv-visionfusion/internal/services"
)

type RedeemVoucher struct {
	Token uuid.UUID `json:"token"`
}

type RedeemVoucherResponse struct {
	PictureURL      string    `json:"picture_url"`
	DestinationPath string    `json:"destination_path"`
	EventUUID       uuid.UUID `json:"event_uuid"`
}

type linksHandler struct {
	download *services.DownloadLinkService
}

func (h *linksHandler) redeem(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	body, err := io.ReadAll(r.Body)
	if err != nil {
		slog.ErrorContext(ctx, "redeemHandler error", "error", err)
		w.WriteHeader(http.StatusInternalServerError)
		return
	}

	var voucher RedeemVoucher
	err = json.Unmarshal(body, &voucher)

	if err != nil {
		slog.ErrorContext(ctx, "redeemHandler unmarshal error", "error", err)
		w.WriteHeader(http.StatusBadRequest)
		return
	}

	link, err := h.download.GetLink(ctx, voucher.Token)

	if err != nil {
		slog.ErrorContext(ctx, "redeemHandler GetLink failed", "error", err)
		w.WriteHeader(http.StatusInternalServerError)
		return
	}
	resp := RedeemVoucherResponse{
		PictureURL:      link.GetURL(),
		DestinationPath: link.GetDestinationPath(),
		EventUUID:       link.GetEventUUID(),
	}

	contents, err := json.Marshal(&resp)

	if err != nil {
		slog.ErrorContext(ctx, "redeemHandler marshal to final json error", "error", err)
		w.WriteHeader(http.StatusInternalServerError)
		return
	}

	slog.InfoContext(ctx, "download token redeemed", "event_id", link.GetEventUUID())

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	w.Write(contents)
}

func LinksRouter(download *services.DownloadLinkService) http.Handler {
	h := &linksHandler{
		download: download,
	}

	linksMux := http.NewServeMux()

	linksMux.HandleFunc("POST /redeem", h.redeem)

	return otelhttp.RouteMiddleware(linksMux)
}
