package newsnow

import (
	"context"
	"sync"
	"time"
)

// RateLimiter 速率限制器接口
type RateLimiter interface {
	Wait(ctx context.Context) error
	Try() bool
	Reset()
	GetStats() RateLimiterStats
}

// RateLimiterStats 速率限制器统计信息
type RateLimiterStats struct {
	RequestsPerSecond float64   `json:"requests_per_second"`
	CurrentTokens     int       `json:"current_tokens"`
	MaxTokens         int       `json:"max_tokens"`
	LastRefill        time.Time `json:"last_refill"`
	TotalRequests     int64     `json:"total_requests"`
	RejectedRequests  int64     `json:"rejected_requests"`
}

// TokenBucketRateLimiter 令牌桶速率限制器
type TokenBucketRateLimiter struct {
	mutex        sync.Mutex
	maxTokens    int
	currentTokens int
	refillRate   time.Duration
	lastRefill   time.Time

	// 统计
	totalRequests    int64
	rejectedRequests int64
}

// TokenBucketConfig 令牌桶配置
type TokenBucketConfig struct {
	MaxTokens    int           `json:"max_tokens"`
	RefillRate   time.Duration `json:"refill_rate"`
	InitialTokens int          `json:"initial_tokens"`
}

// DefaultTokenBucketConfig 默认令牌桶配置
func DefaultTokenBucketConfig() *TokenBucketConfig {
	return &TokenBucketConfig{
		MaxTokens:     10,
		RefillRate:    1 * time.Second,
		InitialTokens: 5,
	}
}

// NewTokenBucketRateLimiter 创建令牌桶速率限制器
func NewTokenBucketRateLimiter(config *TokenBucketConfig) *TokenBucketRateLimiter {
	if config == nil {
		config = DefaultTokenBucketConfig()
	}

	initialTokens := config.InitialTokens
	if initialTokens > config.MaxTokens {
		initialTokens = config.MaxTokens
	}

	return &TokenBucketRateLimiter{
		maxTokens:     config.MaxTokens,
		currentTokens: initialTokens,
		refillRate:    config.RefillRate,
		lastRefill:    time.Now(),
	}
}

// Wait 等待直到可以获取令牌
func (r *TokenBucketRateLimiter) Wait(ctx context.Context) error {
	for {
		if r.Try() {
			return nil
		}

		// 计算下次令牌补充的时间
		r.mutex.Lock()
		nextRefill := r.lastRefill.Add(r.refillRate)
		waitTime := time.Until(nextRefill)
		r.mutex.Unlock()

		if waitTime <= 0 {
			// 立即尝试补充令牌
			time.Sleep(10 * time.Millisecond)
			continue
		}

		select {
		case <-ctx.Done():
			r.mutex.Lock()
			r.rejectedRequests++
			r.mutex.Unlock()
			return ctx.Err()
		case <-time.After(waitTime):
			// 等待时间结束，重新尝试
			continue
		}
	}
}

// Try 尝试获取令牌
func (r *TokenBucketRateLimiter) Try() bool {
	r.mutex.Lock()
	defer r.mutex.Unlock()

	r.refill()

	if r.currentTokens > 0 {
		r.currentTokens--
		r.totalRequests++
		return true
	}

	r.rejectedRequests++
	return false
}

// refill 补充令牌
func (r *TokenBucketRateLimiter) refill() {
	now := time.Now()
	elapsed := now.Sub(r.lastRefill)

	if elapsed >= r.refillRate {
		tokensToAdd := int(elapsed / r.refillRate)
		r.currentTokens += tokensToAdd

		if r.currentTokens > r.maxTokens {
			r.currentTokens = r.maxTokens
		}

		r.lastRefill = now
	}
}

// Reset 重置速率限制器
func (r *TokenBucketRateLimiter) Reset() {
	r.mutex.Lock()
	defer r.mutex.Unlock()

	r.currentTokens = r.maxTokens
	r.lastRefill = time.Now()
	r.totalRequests = 0
	r.rejectedRequests = 0
}

// GetStats 获取统计信息
func (r *TokenBucketRateLimiter) GetStats() RateLimiterStats {
	r.mutex.Lock()
	defer r.mutex.Unlock()

	r.refill()

	requestsPerSecond := float64(0)
	if r.totalRequests > 0 {
		requestsPerSecond = float64(r.totalRequests) / time.Since(r.lastRefill).Seconds()
	}

	return RateLimiterStats{
		RequestsPerSecond: requestsPerSecond,
		CurrentTokens:     r.currentTokens,
		MaxTokens:         r.maxTokens,
		LastRefill:        r.lastRefill,
		TotalRequests:     r.totalRequests,
		RejectedRequests:  r.rejectedRequests,
	}
}

// MultiSourceRateLimiter 多源速率限制器
type MultiSourceRateLimiter struct {
	limiters map[string]RateLimiter
	configs  map[string]*TokenBucketConfig
	mutex    sync.RWMutex
}

// NewMultiSourceRateLimiter 创建多源速率限制器
func NewMultiSourceRateLimiter() *MultiSourceRateLimiter {
	return &MultiSourceRateLimiter{
		limiters: make(map[string]RateLimiter),
		configs:  make(map[string]*TokenBucketConfig),
	}
}

// AddSource 添加源的速率限制
func (m *MultiSourceRateLimiter) AddSource(sourceID string, config *TokenBucketConfig) {
	m.mutex.Lock()
	defer m.mutex.Unlock()

	m.limiters[sourceID] = NewTokenBucketRateLimiter(config)
	m.configs[sourceID] = config
}

// Wait 等待指定源的令牌
func (m *MultiSourceRateLimiter) Wait(ctx context.Context, sourceID string) error {
	m.mutex.RLock()
	limiter, exists := m.limiters[sourceID]
	m.mutex.RUnlock()

	if !exists {
		// 如果没有配置限制器，直接通过
		return nil
	}

	return limiter.Wait(ctx)
}

// Try 尝试获取指定源的令牌
func (m *MultiSourceRateLimiter) Try(sourceID string) bool {
	m.mutex.RLock()
	limiter, exists := m.limiters[sourceID]
	m.mutex.RUnlock()

	if !exists {
		return true
	}

	return limiter.Try()
}

// GetAllStats 获取所有源的统计信息
func (m *MultiSourceRateLimiter) GetAllStats() map[string]RateLimiterStats {
	m.mutex.RLock()
	defer m.mutex.RUnlock()

	stats := make(map[string]RateLimiterStats)
	for sourceID, limiter := range m.limiters {
		stats[sourceID] = limiter.GetStats()
	}

	return stats
}

// ResetSource 重置指定源的速率限制器
func (m *MultiSourceRateLimiter) ResetSource(sourceID string) {
	m.mutex.RLock()
	limiter, exists := m.limiters[sourceID]
	m.mutex.RUnlock()

	if exists {
		limiter.Reset()
	}
}

// RemoveSource 移除源的速率限制
func (m *MultiSourceRateLimiter) RemoveSource(sourceID string) {
	m.mutex.Lock()
	defer m.mutex.Unlock()

	delete(m.limiters, sourceID)
	delete(m.configs, sourceID)
}

// GetConfigs 获取所有源的配置
func (m *MultiSourceRateLimiter) GetConfigs() map[string]*TokenBucketConfig {
	m.mutex.RLock()
	defer m.mutex.RUnlock()

	configs := make(map[string]*TokenBucketConfig)
	for sourceID, config := range m.configs {
		// 深拷贝配置
		configCopy := *config
		configs[sourceID] = &configCopy
	}

	return configs
}

// AdaptiveRateLimiter 自适应速率限制器
type AdaptiveRateLimiter struct {
	*TokenBucketRateLimiter
	successCount    int64
	failureCount    int64
	adjustmentMutex sync.Mutex
	lastAdjustment  time.Time
}

// NewAdaptiveRateLimiter 创建自适应速率限制器
func NewAdaptiveRateLimiter(config *TokenBucketConfig) *AdaptiveRateLimiter {
	return &AdaptiveRateLimiter{
		TokenBucketRateLimiter: NewTokenBucketRateLimiter(config),
		lastAdjustment:         time.Now(),
	}
}

// RecordSuccess 记录成功请求
func (a *AdaptiveRateLimiter) RecordSuccess() {
	a.adjustmentMutex.Lock()
	defer a.adjustmentMutex.Unlock()

	a.successCount++
	a.tryAdjust()
}

// RecordFailure 记录失败请求
func (a *AdaptiveRateLimiter) RecordFailure() {
	a.adjustmentMutex.Lock()
	defer a.adjustmentMutex.Unlock()

	a.failureCount++
	a.tryAdjust()
}

// tryAdjust 尝试调整速率限制
func (a *AdaptiveRateLimiter) tryAdjust() {
	// 每10次请求或每分钟调整一次
	totalRequests := a.successCount + a.failureCount
	if totalRequests < 10 && time.Since(a.lastAdjustment) < time.Minute {
		return
	}

	// 计算成功率
	successRate := float64(a.successCount) / float64(totalRequests)

	// 根据成功率调整
	if successRate > 0.9 && a.currentTokens < a.maxTokens {
		// 成功率高，增加令牌数量
		a.currentTokens = min(a.currentTokens+2, a.maxTokens)
		a.refillRate = max(a.refillRate-time.Millisecond*100, time.Millisecond*500)
	} else if successRate < 0.5 {
		// 成功率低，减少令牌数量或增加补充间隔
		if a.currentTokens > 1 {
			a.currentTokens = a.currentTokens - 1
		} else {
			a.currentTokens = 1
		}
		newRate := a.refillRate + time.Millisecond*200
		if newRate > time.Second*5 {
			a.refillRate = time.Second*5
		} else {
			a.refillRate = newRate
		}
	}

	// 重置计数器
	a.successCount = 0
	a.failureCount = 0
	a.lastAdjustment = time.Now()
}

// GetAdaptiveStats 获取自适应统计信息
func (a *AdaptiveRateLimiter) GetAdaptiveStats() map[string]interface{} {
	a.adjustmentMutex.Lock()
	defer a.adjustmentMutex.Unlock()

	baseStats := a.GetStats()
	totalRequests := a.successCount + a.failureCount
	successRate := float64(0)
	if totalRequests > 0 {
		successRate = float64(a.successCount) / float64(totalRequests) * 100
	}

	adaptiveStats := map[string]interface{}{
		"base_stats":        baseStats,
		"success_count":     a.successCount,
		"failure_count":     a.failureCount,
		"success_rate":      successRate,
		"last_adjustment":   a.lastAdjustment,
	}

	return adaptiveStats
}

	
func max(a, b time.Duration) time.Duration {
	if a > b {
		return a
	}
	return b
}