package ai

import (
    "context"
    "encoding/json"
    "fmt"
    "log"
    "os"
    "time"
)

type KimiAdapter struct {
    base *BaseConnector
    model string
}

func NewKimiAdapter(p Platform, timeoutMs int64, rl *SimpleRateLimiter, logger *log.Logger) *KimiAdapter {
    m := os.Getenv("KIMI_MODEL")
    if m == "" { m = "moonshot-v1-8k" }
    return &KimiAdapter{base: NewBaseConnector(p, time.Duration(timeoutMs)*time.Millisecond, logger, rl), model: m}
}

func (k *KimiAdapter) SendMessage(ctx context.Context, prompt string, conversationID *string) (string, map[string]int, error) {
    payload := map[string]interface{}{"model": k.model, "messages": []map[string]string{{"role": "user", "content": prompt}}}
    b, status, err := k.base.doJSON(ctx, "/v1/chat/completions", payload)
    if err != nil { return "", nil, err }
    if status != 200 { return "", nil, fmt.Errorf("status %d", status) }
    var resp struct{ Choices []struct{ Message struct{ Content string `json:"content"` } `json:"message"` } `json:"choices"`; Usage struct{ PromptTokens int `json:"prompt_tokens"`; CompletionTokens int `json:"completion_tokens"`; TotalTokens int `json:"total_tokens"` } `json:"usage"` }
    if err := json.Unmarshal(b, &resp); err != nil { return "", nil, err }
    if len(resp.Choices) == 0 { return "", nil, fmt.Errorf("empty choices") }
    usage := map[string]int{"prompt_tokens": resp.Usage.PromptTokens, "completion_tokens": resp.Usage.CompletionTokens, "total_tokens": resp.Usage.TotalTokens}
    return resp.Choices[0].Message.Content, usage, nil
}

func (k *KimiAdapter) GetUsageStats(ctx context.Context) (map[string]interface{}, error) { return map[string]interface{}{"model": k.model}, nil }
func (k *KimiAdapter) CheckHealthStatus(ctx context.Context) error { return k.base.CheckHealthStatus(ctx) }
func (k *KimiAdapter) Name() string { return "kimi" }
