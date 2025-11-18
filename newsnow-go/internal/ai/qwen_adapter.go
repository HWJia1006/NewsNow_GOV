package ai

import (
    "context"
    "encoding/json"
    "fmt"
    "log"
    "os"
    "time"
)

type QwenAdapter struct {
    base *BaseConnector
    model string
}

func NewQwenAdapter(p Platform, timeoutMs int64, rl *SimpleRateLimiter, logger *log.Logger) *QwenAdapter {
    m := os.Getenv("QWEN_MODEL")
    if m == "" { m = "qwen-plus" }
    return &QwenAdapter{base: NewBaseConnector(p, time.Duration(timeoutMs)*time.Millisecond, logger, rl), model: m}
}

func (q *QwenAdapter) SendMessage(ctx context.Context, prompt string, conversationID *string) (string, map[string]int, error) {
    payload := map[string]interface{}{
        "model": q.model,
        "messages": []map[string]string{{"role": "user", "content": prompt}},
    }
    b, status, err := q.base.doJSON(ctx, "/v1/chat/completions", payload)
    if err != nil { return "", nil, err }
    if status != 200 { return "", nil, fmt.Errorf("status %d", status) }
    var resp struct{ Choices []struct{ Message struct{ Content string `json:"content"` } `json:"message"` } `json:"choices"`; Usage struct{ PromptTokens int `json:"prompt_tokens"`; CompletionTokens int `json:"completion_tokens"`; TotalTokens int `json:"total_tokens"` } `json:"usage"` }
    if err := json.Unmarshal(b, &resp); err != nil { return "", nil, err }
    if len(resp.Choices) == 0 { return "", nil, fmt.Errorf("empty choices") }
    usage := map[string]int{"prompt_tokens": resp.Usage.PromptTokens, "completion_tokens": resp.Usage.CompletionTokens, "total_tokens": resp.Usage.TotalTokens}
    return resp.Choices[0].Message.Content, usage, nil
}

func (q *QwenAdapter) GetUsageStats(ctx context.Context) (map[string]interface{}, error) { return map[string]interface{}{"model": q.model}, nil }
func (q *QwenAdapter) CheckHealthStatus(ctx context.Context) error { return q.base.CheckHealthStatus(ctx) }
func (q *QwenAdapter) Name() string { return "qwen" }
