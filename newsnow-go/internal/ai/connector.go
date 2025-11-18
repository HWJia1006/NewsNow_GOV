package ai

import (
    "bytes"
    "context"
    "encoding/json"
    "fmt"
    "io"
    "log"
    "net/http"
    "os"
    "strings"
    "sync"
    "time"
)

type SimpleRateLimiter struct {
    rpm    int
    burst  int
    mu     sync.Mutex
    tokens int
    last   time.Time
}

func NewSimpleRateLimiter(rpm, burst int) *SimpleRateLimiter {
    return &SimpleRateLimiter{rpm: rpm, burst: burst, tokens: burst, last: time.Now()}
}

func (l *SimpleRateLimiter) refill() {
    now := time.Now()
    elapsed := now.Sub(l.last)
    add := int(elapsed.Minutes() * float64(l.rpm))
    if add > 0 {
        l.tokens += add
        if l.tokens > l.burst {
            l.tokens = l.burst
        }
        l.last = now
    }
}

func (l *SimpleRateLimiter) Allow() bool {
    l.mu.Lock()
    defer l.mu.Unlock()
    l.refill()
    if l.tokens > 0 {
        l.tokens--
        return true
    }
    return false
}

type AIAdapter interface {
    SendMessage(ctx context.Context, prompt string, conversationID *string) (string, map[string]int, error)
    GetUsageStats(ctx context.Context) (map[string]interface{}, error)
    CheckHealthStatus(ctx context.Context) error
    Name() string
}

type BaseConnector struct {
    name     string
    baseURL  string
    authType string
    headers  map[string]string
    timeout  time.Duration
    logger   *log.Logger
    limiter  *SimpleRateLimiter
    client   *http.Client
}

func NewBaseConnector(p Platform, timeout time.Duration, logger *log.Logger, limiter *SimpleRateLimiter) *BaseConnector {
    if logger == nil { logger = log.Default() }
    return &BaseConnector{
        name:     p.Name,
        baseURL:  strings.TrimRight(p.BaseURL, "/"),
        authType: strings.ToLower(p.AuthType),
        headers:  p.DefaultHeaders,
        timeout:  timeout,
        logger:   logger,
        limiter:  limiter,
        client:   &http.Client{Timeout: timeout},
    }
}

func (b *BaseConnector) sign(req *http.Request) {
    keyEnv := strings.ToUpper(b.name) + "_API_KEY"
    token := os.Getenv(keyEnv)
    if b.authType == "bearer" && token != "" {
        req.Header.Set("Authorization", "Bearer "+token)
    }
}

func (b *BaseConnector) doJSON(ctx context.Context, path string, payload any) ([]byte, int, error) {
    if b.limiter != nil && !b.limiter.Allow() {
        return nil, 0, fmt.Errorf("rate limit exceeded")
    }
    body, err := json.Marshal(payload)
    if err != nil { return nil, 0, err }
    url := b.baseURL + path
    req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
    if err != nil { return nil, 0, err }
    for k, v := range b.headers { req.Header.Set(k, v) }
    b.sign(req)
    start := time.Now()
    resp, err := b.client.Do(req)
    if err != nil { b.logger.Printf("[%s] 请求失败: %v", b.name, err); return nil, 0, err }
    defer resp.Body.Close()
    rb, err := ioReadAll(resp.Body)
    if err != nil { return nil, resp.StatusCode, err }
    b.logger.Printf("[%s] 请求完成 %s 状态=%d 耗时=%dms", b.name, path, resp.StatusCode, time.Since(start).Milliseconds())
    return rb, resp.StatusCode, nil
}

func (b *BaseConnector) CheckHealthStatus(ctx context.Context) error {
    req, _ := http.NewRequestWithContext(ctx, http.MethodGet, b.baseURL+"/", nil)
    for k, v := range b.headers { req.Header.Set(k, v) }
    b.sign(req)
    resp, err := b.client.Do(req)
    if err != nil { return err }
    defer resp.Body.Close()
    if resp.StatusCode >= 200 && resp.StatusCode < 500 { return nil }
    return fmt.Errorf("status %d", resp.StatusCode)
}

func (b *BaseConnector) Name() string { return b.name }

func ioReadAll(r io.Reader) ([]byte, error) { buf := bytes.NewBuffer(nil); _, err := buf.ReadFrom(r); return buf.Bytes(), err }
