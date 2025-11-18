package ai

import (
    "bytes"
    "context"
    "encoding/json"
    "fmt"
    "io"
    "log"
    "math"
    "math/rand"
    "net/http"
    "strings"
    // "sync"
    "time"
)

// OpenAIClient OpenAI客户端
type OpenAIClient struct {
	config     *AIProvider
	httpClient *http.Client
	logger     *log.Logger
	rateLimiter *RateLimiter
}

// NewOpenAIClient 创建OpenAI客户端
func NewOpenAIClient(config *AIProvider, logger *log.Logger) *OpenAIClient {
	if logger == nil {
		logger = log.Default()
	}

	return &OpenAIClient{
		config: config,
		httpClient: &http.Client{
			Timeout: time.Duration(config.Timeout) * time.Second,
		},
		logger: logger,
		rateLimiter: NewRateLimiter(config.RateLimit),
	}
}

// Call 调用OpenAI API
func (c *OpenAIClient) Call(ctx context.Context, prompt string) (string, error) {
	// 1. 速率限制
	if err := c.rateLimiter.Wait(ctx); err != nil {
		return "", fmt.Errorf("速率限制等待失败: %w", err)
	}

	// 2. 构建请求
	request := OpenAIRequest{
		Model:       c.config.Model,
		MaxTokens:   c.config.MaxTokens,
		Temperature: c.config.Temperature,
		Messages: []Message{
			{
				Role:    "system",
				Content: "你是一个专业的新闻分析助手。请严格按照要求的JSON格式回复，确保所有字段都存在且格式正确。",
			},
			{
				Role:    "user",
				Content: prompt,
			},
		},
	}

	// 3. 序列化请求
	requestBody, err := json.Marshal(request)
	if err != nil {
		return "", fmt.Errorf("序列化请求失败: %w", err)
	}

	// 4. 创建HTTP请求
	apiURL := "https://api.openai.com/v1/chat/completions"
	if c.config.BaseURL != "" {
		apiURL = fmt.Sprintf("%s/v1/chat/completions", strings.TrimRight(c.config.BaseURL, "/"))
	}

	req, err := http.NewRequestWithContext(ctx, "POST", apiURL, bytes.NewBuffer(requestBody))
	if err != nil {
		return "", fmt.Errorf("创建请求失败: %w", err)
	}

	// 5. 设置请求头
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", c.config.APIKey))

	// 添加自定义headers
	for key, value := range c.config.Headers {
		req.Header.Set(key, value)
	}

	// 6. 记录请求日志
	traceID := GetTraceID(ctx)
	startTime := time.Now()
	c.logger.Printf("[TraceID: %s] 发送AI请求: model=%s, tokens=%d",
		traceID, c.config.Model, len(request.Messages[1].Content))

	// 7. 执行请求
	resp, err := c.httpClient.Do(req)
	if err != nil {
		c.logAIRequest(traceID, startTime, request, 0, false, err.Error())
		return "", fmt.Errorf("API请求失败: %w", err)
	}
	defer resp.Body.Close()

	// 8. 读取响应
	responseBody, err := io.ReadAll(resp.Body)
	if err != nil {
		c.logAIRequest(traceID, startTime, request, resp.StatusCode, false, err.Error())
		return "", fmt.Errorf("读取响应失败: %w", err)
	}

	// 9. 检查状态码
	if resp.StatusCode != http.StatusOK {
		c.logAIRequest(traceID, startTime, request, resp.StatusCode, false, string(responseBody))
		return "", fmt.Errorf("API返回错误状态码 %d: %s", resp.StatusCode, string(responseBody))
	}

	// 10. 解析响应
	var openAIResp OpenAIResponse
	if err := json.Unmarshal(responseBody, &openAIResp); err != nil {
		c.logAIRequest(traceID, startTime, request, resp.StatusCode, false, err.Error())
		return "", fmt.Errorf("解析响应失败: %w", err)
	}

	// 11. 提取内容
	if len(openAIResp.Choices) == 0 {
		c.logAIRequest(traceID, startTime, request, resp.StatusCode, false, "No choices in response")
		return "", fmt.Errorf("响应中没有choices")
	}

	content := openAIResp.Choices[0].Message.Content

	// 12. 记录成功日志
	c.logAIRequest(traceID, startTime, request, resp.StatusCode, true, "",
		openAIResp.Usage.PromptTokens, openAIResp.Usage.CompletionTokens, openAIResp.Usage.TotalTokens)

	return content, nil
}

// CallWithRetry 带重试的调用
func (c *OpenAIClient) CallWithRetry(ctx context.Context, prompt string, maxRetries int) (string, error) {
	var lastErr error

	for attempt := 0; attempt < maxRetries; attempt++ {
		response, err := c.Call(ctx, prompt)
		if err == nil {
			return response, nil
		}

		lastErr = err
		c.logger.Printf("AI调用失败 (attempt %d/%d): %v", attempt+1, maxRetries, err)

		// 检查是否需要重试
		if !shouldRetry(err) {
			return "", err
		}

		// 计算退避时间
		delay := calculateBackoff(attempt)
		c.logger.Printf("等待 %v 后重试...", delay)

		select {
		case <-time.After(delay):
			// 继续重试
		case <-ctx.Done():
			return "", ctx.Err()
		}
	}

	return "", fmt.Errorf("达到最大重试次数: %w", lastErr)
}

// shouldRetry 判断是否需要重试
func shouldRetry(err error) bool {
	errStr := err.Error()

	switch {
	case strings.Contains(errStr, "429"): // Too Many Requests
		return true
	case strings.Contains(errStr, "5") && strings.Contains(errStr, "status code"): // 5xx errors
		return true
	case strings.Contains(errStr, "timeout"):
		return true
	case strings.Contains(errStr, "connection reset"):
		return true
	case strings.Contains(errStr, "context deadline exceeded"):
		return true
	default:
		return false
	}
}

// calculateBackoff 计算退避时间
func calculateBackoff(attempt int) time.Duration {
	// 指数退避: 2^attempt 秒
	backoff := math.Pow(2, float64(attempt))

	// 添加随机抖动
	jitter := 0.1 * backoff
    backoff = backoff + (jitter * (2*rand.Float64() - 1))

	// 最大10秒
	if backoff > 10 {
		backoff = 10
	}

	return time.Duration(backoff) * time.Second
}

// logAIRequest 记录AI请求日志
func (c *OpenAIClient) logAIRequest(
	traceID string,
	startTime time.Time,
	request OpenAIRequest,
	statusCode int,
	success bool,
	errorMsg string,
	tokens ...int,
) {
	if !c.config.Enabled {
		return
	}

	duration := time.Since(startTime)

	var promptTokens, completionTokens, totalTokens int
	if len(tokens) >= 3 {
		promptTokens = tokens[0]
		completionTokens = tokens[1]
		totalTokens = tokens[2]
	}

	logEntry := AIRequestLog{
		URL:              "https://api.openai.com/v1/chat/completions",
		TaskType:         "chat.completion",
		Provider:         "openai",
		Model:            c.config.Model,
		PromptTokens:     promptTokens,
		CompletionTokens: completionTokens,
		TotalTokens:      totalTokens,
		Duration:         duration,
		Success:          success,
		Error:            errorMsg,
		Timestamp:        time.Now(),
	}

	if success {
		c.logger.Printf("[TraceID: %s] AI请求成功: duration=%v, tokens=%d",
			traceID, duration, totalTokens)
	} else {
		c.logger.Printf("[TraceID: %s] AI请求失败: status=%d, error=%s, duration=%v",
			traceID, statusCode, errorMsg, duration)
	}

	// 这里可以将日志写入文件或发送到监控系统
	_ = logEntry
}

// GetTraceID 从上下文获取TraceID
func GetTraceID(ctx context.Context) string {
	if traceID, ok := ctx.Value(ContextKeyTraceID).(string); ok {
		return traceID
	}
	return ""
}

func WithTraceID(ctx context.Context, id string) context.Context { return context.WithValue(ctx, ContextKeyTraceID, id) }

// RateLimiter 速率限制器
// 使用 summarizer.go 中的速率限制实现

// 统计接口调用成功率（占位，可在监控模块实现）
