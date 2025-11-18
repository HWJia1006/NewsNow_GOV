package ai

import (
    "context"
    "encoding/json"
    "fmt"
    "log"
    "os"
    "time"
)

type DoubaoAdapter struct {
    base *BaseConnector
    model string
}

func NewDoubaoAdapter(p Platform, timeoutMs int64, rl *SimpleRateLimiter, logger *log.Logger) *DoubaoAdapter {
    m := os.Getenv("DOUBAO_MODEL")
    if m == "" { m = "doubao-lite-32k" }
    return &DoubaoAdapter{base: NewBaseConnector(p, time.Duration(timeoutMs)*time.Millisecond, logger, rl), model: m}
}

func (d *DoubaoAdapter) SendMessage(ctx context.Context, prompt string, conversationID *string) (string, map[string]int, error) {
    payload := map[string]interface{}{"model": d.model, "messages": []map[string]string{{"role": "user", "content": prompt}}}
    b, status, err := d.base.doJSON(ctx, "/v1/chat/completions", payload)
    if err != nil { return "", nil, err }
    if status != 200 { return "", nil, fmt.Errorf("status %d", status) }
    var resp struct{ Choices []struct{ Message struct{ Content string `json:"content"` } `json:"message"` } `json:"choices"`; Usage struct{ PromptTokens int `json:"prompt_tokens"`; CompletionTokens int `json:"completion_tokens"`; TotalTokens int `json:"total_tokens"` } `json:"usage"` }
    if err := json.Unmarshal(b, &resp); err != nil { return "", nil, err }
    if len(resp.Choices) == 0 { return "", nil, fmt.Errorf("empty choices") }
    usage := map[string]int{"prompt_tokens": resp.Usage.PromptTokens, "completion_tokens": resp.Usage.CompletionTokens, "total_tokens": resp.Usage.TotalTokens}
    return resp.Choices[0].Message.Content, usage, nil
}

func (d *DoubaoAdapter) GetUsageStats(ctx context.Context) (map[string]interface{}, error) { return map[string]interface{}{"model": d.model}, nil }
func (d *DoubaoAdapter) CheckHealthStatus(ctx context.Context) error { return d.base.CheckHealthStatus(ctx) }
func (d *DoubaoAdapter) Name() string { return "doubao" }
