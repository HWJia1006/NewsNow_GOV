package ai

import (
    "context"
    "errors"
    "log"
    "math"
    "time"
)

type NormalizedResponse struct {
    Platform   string            `json:"platform"`
    Content    string            `json:"content"`
    Usage      map[string]int    `json:"usage"`
    DurationMs int64             `json:"duration_ms"`
}

type AIRequestHandler struct {
    reg    *AdapterRegistry
    logger *log.Logger
}

func NewAIRequestHandler(reg *AdapterRegistry, logger *log.Logger) *AIRequestHandler {
    if logger == nil { logger = log.Default() }
    return &AIRequestHandler{reg: reg, logger: logger}
}

func (h *AIRequestHandler) SendMessage(ctx context.Context, prompt string, conversationID *string) (*NormalizedResponse, error) {
    if prompt == "" { return nil, errors.New("empty prompt") }
    var lastErr error
    start := time.Now()
    for i := 0; i < 3; i++ {
        for _, ad := range h.reg.List() {
            if err := ad.CheckHealthStatus(ctx); err != nil { lastErr = err; continue }
            content, usage, err := ad.SendMessage(ctx, prompt, conversationID)
            if err == nil {
                return &NormalizedResponse{Platform: ad.Name(), Content: content, Usage: usage, DurationMs: time.Since(start).Milliseconds()}, nil
            }
            lastErr = err
        }
        backoff := time.Duration(math.Pow(2, float64(i))) * 500 * time.Millisecond
        time.Sleep(backoff)
    }
    return nil, lastErr
}
