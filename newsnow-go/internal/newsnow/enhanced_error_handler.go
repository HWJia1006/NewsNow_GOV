package newsnow

import (
	"context"
	"fmt"
	"math"
	"math/rand"
	"net"
	"net/url"
	"strings"
	"sync"
	"time"
)

// ErrorType 错误类型
type ErrorType string

const (
	ErrorTypeNetwork        ErrorType = "network"
	ErrorTypeTimeout        ErrorType = "timeout"
	ErrorTypeDNS            ErrorType = "dns"
	ErrorTypeParse          ErrorType = "parse"
	ErrorTypeValidate       ErrorType = "validate"
	ErrorTypeRateLimit      ErrorType = "rate_limit"
	ErrorTypeAuth           ErrorType = "auth"
	ErrorTypeServerError    ErrorType = "server_error"
	ErrorTypeClientError    ErrorType = "client_error"
	ErrorTypeCircuitBreaker ErrorType = "circuit_breaker"
	ErrorTypeUnknown        ErrorType = "unknown"
)

// EnhancedError 增强的错误结构
type EnhancedError struct {
	Type         ErrorType   `json:"type"`
	Source       string      `json:"source"`
	Message      string      `json:"message"`
	Original     error       `json:"-"`
	Retryable    bool        `json:"retryable"`
	MaxRetries   int         `json:"max_retries"`
	CurrentRetry int         `json:"current_retry"`
	Severity     string      `json:"severity"`
	Timestamp    time.Time   `json:"timestamp"`
	Context      map[string]interface{} `json:"context"`
}

// Error 错误接口实现
func (e *EnhancedError) Error() string {
	if e.Source != "" {
		return fmt.Sprintf("[%s:%s] %s", e.Source, e.Type, e.Message)
	}
	return fmt.Sprintf("[%s] %s", e.Type, e.Message)
}

// Unwrap 支持错误链
func (e *EnhancedError) Unwrap() error {
	return e.Original
}

// IsRetryable 是否可重试
func (e *EnhancedError) IsRetryable() bool {
	return e.Retryable && e.CurrentRetry < e.MaxRetries
}

// RetryStrategy 重试策略
type RetryStrategy interface {
	ShouldRetry(err *EnhancedError) bool
	GetDelay(attempt int) time.Duration
	GetMaxRetries() int
}

// ExponentialBackoffStrategy 指数退避策略
type ExponentialBackoffStrategy struct {
	BaseDelay     time.Duration
	MaxDelay      time.Duration
	Multiplier    float64
	Jitter        float64
	MaxRetries    int
	RetryableErrors map[ErrorType]bool
}

// NewExponentialBackoffStrategy 创建指数退避策略
func NewExponentialBackoffStrategy() *ExponentialBackoffStrategy {
	retryableErrors := map[ErrorType]bool{
		ErrorTypeNetwork:        true,
		ErrorTypeTimeout:        true,
		ErrorTypeDNS:            true,
		ErrorTypeServerError:    true,
		ErrorTypeRateLimit:      true,
	}

	return &ExponentialBackoffStrategy{
		BaseDelay:     100 * time.Millisecond,
		MaxDelay:      30 * time.Second,
		Multiplier:    2.0,
		Jitter:        0.1,
		MaxRetries:    3,
		RetryableErrors: retryableErrors,
	}
}

// ShouldRetry 判断是否应该重试
func (s *ExponentialBackoffStrategy) ShouldRetry(err *EnhancedError) bool {
	if !err.IsRetryable() {
		return false
	}

	retryable, exists := s.RetryableErrors[err.Type]
	if !exists {
		return false
	}

	return retryable && err.CurrentRetry < s.MaxRetries
}

// GetDelay 获取重试延迟
func (s *ExponentialBackoffStrategy) GetDelay(attempt int) time.Duration {
	delay := float64(s.BaseDelay) * math.Pow(s.Multiplier, float64(attempt))
	if delay > float64(s.MaxDelay) {
		delay = float64(s.MaxDelay)
	}

	// 添加抖动
	jitter := delay * s.Jitter * (rand.Float64()*2 - 1)
	delay += jitter

	return time.Duration(delay)
}

// GetMaxRetries 获取最大重试次数
func (s *ExponentialBackoffStrategy) GetMaxRetries() int {
	return s.MaxRetries
}

// ErrorHandler 错误处理器
type ErrorHandler struct {
	strategies map[string]RetryStrategy
	logger     Logger
	mutex      sync.RWMutex
	metrics    *ErrorMetrics
}

// ErrorMetrics 错误指标
type ErrorMetrics struct {
	TotalErrors      int64                    `json:"total_errors"`
	ErrorsByType     map[ErrorType]int64      `json:"errors_by_type"`
	ErrorsBySource   map[string]int64         `json:"errors_by_source"`
	RetryAttempts    int64                    `json:"retry_attempts"`
	SuccessfulRetries int64                  `json:"successful_retries"`
	LastErrorTime    time.Time                `json:"last_error_time"`
	AverageDelay     time.Duration            `json:"average_delay"`
}

// NewErrorHandler 创建错误处理器
func NewErrorHandler(logger Logger) *ErrorHandler {
	return &ErrorHandler{
		strategies: make(map[string]RetryStrategy),
		logger:     logger,
		metrics: &ErrorMetrics{
			ErrorsByType:   make(map[ErrorType]int64),
			ErrorsBySource: make(map[string]int64),
		},
	}
}

// RegisterStrategy 注册重试策略
func (h *ErrorHandler) RegisterStrategy(source string, strategy RetryStrategy) {
	h.mutex.Lock()
	defer h.mutex.Unlock()
	h.strategies[source] = strategy
}

// ClassifyError 分类错误
func (h *ErrorHandler) ClassifyError(err error, source string) *EnhancedError {
	enhancedErr := &EnhancedError{
		Source:    source,
		Timestamp: time.Now(),
		Context:   make(map[string]interface{}),
	}

	// 如果已经是EnhancedError，直接返回
	if enhanced, ok := err.(*EnhancedError); ok {
		return enhanced
	}

	// 根据错误类型分类
	if netErr, ok := err.(net.Error); ok {
		if netErr.Timeout() {
			enhancedErr.Type = ErrorTypeTimeout
			enhancedErr.Severity = "medium"
		} else if netErr.Temporary() {
			enhancedErr.Type = ErrorTypeNetwork
			enhancedErr.Severity = "medium"
		} else {
			enhancedErr.Type = ErrorTypeNetwork
			enhancedErr.Severity = "high"
		}
	} else if urlErr, ok := err.(*url.Error); ok {
		if strings.Contains(urlErr.Error(), "timeout") {
			enhancedErr.Type = ErrorTypeTimeout
		} else if strings.Contains(urlErr.Error(), "no such host") ||
		          strings.Contains(urlErr.Error(), "lookup") {
			enhancedErr.Type = ErrorTypeDNS
		} else {
			enhancedErr.Type = ErrorTypeNetwork
		}
		enhancedErr.Severity = "high"
	} else if strings.Contains(err.Error(), "connection refused") ||
	          strings.Contains(err.Error(), "no route to host") {
		enhancedErr.Type = ErrorTypeNetwork
		enhancedErr.Severity = "high"
	} else if strings.Contains(err.Error(), "parse") ||
	          strings.Contains(err.Error(), "unmarshal") ||
	          strings.Contains(err.Error(), "invalid format") {
		enhancedErr.Type = ErrorTypeParse
		enhancedErr.Severity = "low"
	} else if strings.Contains(err.Error(), "validate") ||
	          strings.Contains(err.Error(), "invalid") {
		enhancedErr.Type = ErrorTypeValidate
		enhancedErr.Severity = "low"
	} else if strings.Contains(err.Error(), "rate limit") ||
	          strings.Contains(err.Error(), "too many requests") {
		enhancedErr.Type = ErrorTypeRateLimit
		enhancedErr.Severity = "medium"
	} else if strings.Contains(err.Error(), "unauthorized") ||
	          strings.Contains(err.Error(), "forbidden") {
		enhancedErr.Type = ErrorTypeAuth
		enhancedErr.Severity = "high"
	} else if strings.Contains(err.Error(), "500") ||
	          strings.Contains(err.Error(), "502") ||
	          strings.Contains(err.Error(), "503") ||
	          strings.Contains(err.Error(), "504") {
		enhancedErr.Type = ErrorTypeServerError
		enhancedErr.Severity = "medium"
	} else if strings.Contains(err.Error(), "400") ||
	          strings.Contains(err.Error(), "404") ||
	          strings.Contains(err.Error(), "client error") {
		enhancedErr.Type = ErrorTypeClientError
		enhancedErr.Severity = "low"
	} else {
		enhancedErr.Type = ErrorTypeUnknown
		enhancedErr.Severity = "medium"
	}

	enhancedErr.Original = err
	enhancedErr.Message = err.Error()

	// 设置默认重试属性
	h.setDefaultRetryProperties(enhancedErr)

	// 记录指标
	h.recordErrorMetrics(enhancedErr)

	return enhancedErr
}

// setDefaultRetryProperties 设置默认重试属性
func (h *ErrorHandler) setDefaultRetryProperties(err *EnhancedError) {
	switch err.Type {
	case ErrorTypeNetwork, ErrorTypeTimeout, ErrorTypeDNS:
		err.Retryable = true
		err.MaxRetries = 3
	case ErrorTypeServerError, ErrorTypeRateLimit:
		err.Retryable = true
		err.MaxRetries = 2
	case ErrorTypeParse, ErrorTypeValidate, ErrorTypeAuth:
		err.Retryable = false
		err.MaxRetries = 0
	default:
		err.Retryable = true
		err.MaxRetries = 1
	}
}

// recordErrorMetrics 记录错误指标
func (h *ErrorHandler) recordErrorMetrics(err *EnhancedError) {
	h.mutex.Lock()
	defer h.mutex.Unlock()

	h.metrics.TotalErrors++
	h.metrics.ErrorsByType[err.Type]++
	h.metrics.ErrorsBySource[err.Source]++
	h.metrics.LastErrorTime = err.Timestamp
}

// HandleWithRetry 带重试的错误处理
func (h *ErrorHandler) HandleWithRetry(source string, fn func() error, ctx context.Context) error {
	h.mutex.RLock()
	strategy, exists := h.strategies[source]
	h.mutex.RUnlock()

	if !exists {
		strategy = NewExponentialBackoffStrategy()
	}

	var lastErr error
	maxRetries := strategy.GetMaxRetries()

	for attempt := 0; attempt <= maxRetries; attempt++ {
		// 执行函数
		err := fn()
		if err == nil {
			// 成功，记录成功重试
			if attempt > 0 {
				h.recordSuccessfulRetry()
			}
			return nil
		}

		// 分类错误
		enhancedErr := h.ClassifyError(err, source)
		enhancedErr.CurrentRetry = attempt

		// 记录重试尝试
		if attempt > 0 {
			h.recordRetryAttempt()
		}

		// 检查是否应该重试
		if !strategy.ShouldRetry(enhancedErr) {
			h.logger.Printf("停止重试 [%s]: %v", source, enhancedErr)
			return enhancedErr
		}

		// 最后一次尝试，不再延迟
		if attempt == maxRetries {
			h.logger.Printf("达到最大重试次数 [%s]: %v", source, enhancedErr)
			return enhancedErr
		}

		// 获取延迟时间
		delay := strategy.GetDelay(attempt)
		h.logger.Printf("重试 [%s] 第%d次，延迟 %v: %v", source, attempt+1, delay, enhancedErr)

		// 等待重试延迟或上下文取消
		select {
		case <-ctx.Done():
			return fmt.Errorf("context canceled during retry: %w", ctx.Err())
		case <-time.After(delay):
			// 继续重试
		}

		lastErr = enhancedErr
	}

	return lastErr
}

// recordRetryAttempt 记录重试尝试
func (h *ErrorHandler) recordRetryAttempt() {
	h.mutex.Lock()
	defer h.mutex.Unlock()
	h.metrics.RetryAttempts++
}

// recordSuccessfulRetry 记录成功重试
func (h *ErrorHandler) recordSuccessfulRetry() {
	h.mutex.Lock()
	defer h.mutex.Unlock()
	h.metrics.SuccessfulRetries++
}

// GetMetrics 获取错误指标
func (h *ErrorHandler) GetMetrics() *ErrorMetrics {
	h.mutex.RLock()
	defer h.mutex.RUnlock()

	// 返回指标的副本
	metrics := *h.metrics
	metrics.ErrorsByType = make(map[ErrorType]int64)
	metrics.ErrorsBySource = make(map[string]int64)

	for k, v := range h.metrics.ErrorsByType {
		metrics.ErrorsByType[k] = v
	}

	for k, v := range h.metrics.ErrorsBySource {
		metrics.ErrorsBySource[k] = v
	}

	return &metrics
}

// ResetMetrics 重置指标
func (h *ErrorHandler) ResetMetrics() {
	h.mutex.Lock()
	defer h.mutex.Unlock()

	h.metrics = &ErrorMetrics{
		ErrorsByType:   make(map[ErrorType]int64),
		ErrorsBySource: make(map[string]int64),
	}
}

// GracefulDegradation 优雅降级处理器
type GracefulDegradation struct {
	fallbackSources map[string][]string  // 源到备用源的映射
	errorHandler    *ErrorHandler
	logger          Logger
}

// NewGracefulDegradation 创建优雅降降级处理器
func NewGracefulDegradation(errorHandler *ErrorHandler, logger Logger) *GracefulDegradation {
	return &GracefulDegradation{
		fallbackSources: make(map[string][]string),
		errorHandler:    errorHandler,
		logger:          logger,
	}
}

// RegisterFallback 注册备用源
func (gd *GracefulDegradation) RegisterFallback(primarySource string, fallbackSources ...string) {
	gd.fallbackSources[primarySource] = fallbackSources
}

// ExecuteWithFallback 带备用源的执行
func (gd *GracefulDegradation) ExecuteWithFallback(source string, primaryFn func() ([]NewsItem, error), fallbackFns map[string]func() ([]NewsItem, error)) ([]NewsItem, error) {
	// 尝试主要源
	result, err := primaryFn()
	if err == nil && len(result) > 0 {
		gd.logger.Printf("主要源 [%s] 执行成功，获取 %d 条结果", source, len(result))
		return result, nil
	}

	// 记录主要源失败
	enhancedErr := gd.errorHandler.ClassifyError(err, source)
	gd.logger.Printf("主要源 [%s] 失败: %v，尝试备用源", source, enhancedErr)

	// 尝试备用源
	if fallbacks, exists := gd.fallbackSources[source]; exists {
		for _, fallbackSource := range fallbacks {
			if fallbackFn, exists := fallbackFns[fallbackSource]; exists {
				result, err := fallbackFn()
				if err == nil && len(result) > 0 {
					gd.logger.Printf("备用源 [%s] 执行成功，获取 %d 条结果", fallbackSource, len(result))
					return result, nil
				}
				gd.logger.Printf("备用源 [%s] 也失败了: %v", fallbackSource, err)
			}
		}
	}

	// 所有源都失败，返回空结果而不是错误
	gd.logger.Printf("所有源都失败，返回空结果")
	return []NewsItem{}, enhancedErr
}

// GetFallbackSources 获取备用源列表
func (gd *GracefulDegradation) GetFallbackSources(source string) []string {
	if fallbacks, exists := gd.fallbackSources[source]; exists {
		return fallbacks
	}
	return []string{}
}