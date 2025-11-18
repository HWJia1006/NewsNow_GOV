package newsnow

import (
	"context"
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

// CircuitState 熔断器状态
type CircuitState int32

const (
	StateClosed CircuitState = iota
	StateOpen
	StateHalfOpen
)

// String 返回状态的字符串表示
func (s CircuitState) String() string {
	switch s {
	case StateClosed:
		return "CLOSED"
	case StateOpen:
		return "OPEN"
	case StateHalfOpen:
		return "HALF_OPEN"
	default:
		return "UNKNOWN"
	}
}

// CircuitBreakerConfig 熔断器配置
type CircuitBreakerConfig struct {
	MaxFailures        int           `json:"max_failures"`         // 最大失败次数
	Timeout            time.Duration `json:"timeout"`              // 熔断器打开超时时间
	ResetTimeout       time.Duration `json:"reset_timeout"`        // 重置超时时间
	HalfOpenMaxCalls   int           `json:"half_open_max_calls"`  // 半开状态最大调用次数
	SuccessThreshold   int           `json:"success_threshold"`    // 半开状态成功阈值
	FailureThreshold   int           `json:"failure_threshold"`    // 半开状态失败阈值
	Enabled            bool          `json:"enabled"`              // 是否启用
	MonitoringWindow   time.Duration `json:"monitoring_window"`    // 监控窗口时间
	MinRequests        int           `json:"min_requests"`         // 最小请求数
}

// DefaultCircuitBreakerConfig 返回默认熔断器配置
func DefaultCircuitBreakerConfig() *CircuitBreakerConfig {
	return &CircuitBreakerConfig{
		MaxFailures:       5,                  // 5次失败后熔断
		Timeout:          60 * time.Second,    // 熔断1分钟
		ResetTimeout:     30 * time.Second,    // 半开状态30秒
		HalfOpenMaxCalls: 3,                  // 半开状态最多3次调用
		SuccessThreshold: 2,                  // 半开状态2次成功则关闭
		FailureThreshold: 1,                  // 半开状态1次失败则打开
		Enabled:          true,               // 启用熔断器
		MonitoringWindow: 5 * time.Minute,    // 监控窗口5分钟
		MinRequests:      10,                 // 最少10次请求才进行统计
	}
}

// CircuitBreakerMetrics 熔断器指标
type CircuitBreakerMetrics struct {
	TotalRequests      int64     `json:"total_requests"`
	SuccessfulRequests int64     `json:"successful_requests"`
	FailedRequests     int64     `json:"failed_requests"`
	ConsecutiveFailures int64    `json:"consecutive_failures"`
	ConsecutiveSuccess int64    `json:"consecutive_success"`
	LastFailureTime    time.Time `json:"last_failure_time"`
	LastSuccessTime    time.Time `json:"last_success_time"`
	AverageResponseTime time.Duration `json:"average_response_time"`
	State              CircuitState `json:"state"`
	StateChangeTime    time.Time `json:"state_change_time"`
}

// CircuitBreaker 熔断器
type CircuitBreaker struct {
	name        string
	config      *CircuitBreakerConfig
	state       CircuitState
	metrics     *CircuitBreakerMetrics
	mutex       sync.RWMutex
	halfOpenCalls int32
	lastStateChange time.Time

	// 上下文控制
	ctx    context.Context
	cancel context.CancelFunc
}

// NewCircuitBreaker 创建熔断器
func NewCircuitBreaker(name string, config *CircuitBreakerConfig) *CircuitBreaker {
	if config == nil {
		config = DefaultCircuitBreakerConfig()
	}

	ctx, cancel := context.WithCancel(context.Background())

	cb := &CircuitBreaker{
		name:             name,
		config:           config,
		state:            StateClosed,
		metrics:          &CircuitBreakerMetrics{},
		lastStateChange:  time.Now(),
		ctx:              ctx,
		cancel:           cancel,
	}

	return cb
}

// Call 执行受保护的方法
func (cb *CircuitBreaker) Call(fn func() error) error {
	if !cb.config.Enabled {
		return fn()
	}

	// 检查是否可以执行请求
	if !cb.canExecute() {
		return fmt.Errorf("circuit breaker '%s' is %s", cb.name, cb.state.String())
	}

	startTime := time.Now()

	// 执行函数
	err := fn()
	duration := time.Since(startTime)

	// 记录指标
	cb.recordMetrics(err == nil, duration)

	// 更新状态
	cb.updateState(err == nil)

	return err
}

// CallWithContext 带上下文的执行方法
func (cb *CircuitBreaker) CallWithContext(ctx context.Context, fn func(context.Context) error) error {
	if !cb.config.Enabled {
		return fn(ctx)
	}

	// 检查是否可以执行请求
	if !cb.canExecute() {
		return fmt.Errorf("circuit breaker '%s' is %s", cb.name, cb.state.String())
	}

	// 创建带超时的上下文
	callCtx, cancel := context.WithTimeout(ctx, cb.config.Timeout)
	defer cancel()

	startTime := time.Now()

	// 执行函数
	err := fn(callCtx)
	duration := time.Since(startTime)

	// 记录指标
	cb.recordMetrics(err == nil, duration)

	// 更新状态
	cb.updateState(err == nil)

	return err
}

// canExecute 检查是否可以执行请求
func (cb *CircuitBreaker) canExecute() bool {
	cb.mutex.RLock()
	defer cb.mutex.RUnlock()

	switch cb.state {
	case StateClosed:
		return true
	case StateOpen:
		// 检查是否超时，超时后转为半开状态
		if time.Since(cb.lastStateChange) > cb.config.Timeout {
			cb.transitionToHalfOpen()
			return true
		}
		return false
	case StateHalfOpen:
		// 半开状态限制调用次数
		return atomic.LoadInt32(&cb.halfOpenCalls) < int32(cb.config.HalfOpenMaxCalls)
	default:
		return false
	}
}

// recordMetrics 记录指标
func (cb *CircuitBreaker) recordMetrics(success bool, duration time.Duration) {
	cb.mutex.Lock()
	defer cb.mutex.Unlock()

	// 更新总请求数
	atomic.AddInt64(&cb.metrics.TotalRequests, 1)

	if success {
		// 成功指标
		atomic.AddInt64(&cb.metrics.SuccessfulRequests, 1)
		atomic.AddInt64(&cb.metrics.ConsecutiveSuccess, 1)
		atomic.StoreInt64(&cb.metrics.ConsecutiveFailures, 0)
		cb.metrics.LastSuccessTime = time.Now()

		// 更新平均响应时间
		if cb.metrics.AverageResponseTime == 0 {
			cb.metrics.AverageResponseTime = duration
		} else {
			cb.metrics.AverageResponseTime = (cb.metrics.AverageResponseTime + duration) / 2
		}
	} else {
		// 失败指标
		atomic.AddInt64(&cb.metrics.FailedRequests, 1)
		atomic.AddInt64(&cb.metrics.ConsecutiveFailures, 1)
		atomic.StoreInt64(&cb.metrics.ConsecutiveSuccess, 0)
		cb.metrics.LastFailureTime = time.Now()
	}
}

// updateState 更新熔断器状态
func (cb *CircuitBreaker) updateState(success bool) {
	cb.mutex.Lock()
	defer cb.mutex.Unlock()

	switch cb.state {
	case StateClosed:
		if !success {
			// 检查是否达到失败阈值
			if atomic.LoadInt64(&cb.metrics.ConsecutiveFailures) >= int64(cb.config.MaxFailures) {
				cb.transitionToOpen()
			}
		}

	case StateHalfOpen:
		if success {
			// 检查是否达到成功阈值
			if atomic.LoadInt64(&cb.metrics.ConsecutiveSuccess) >= int64(cb.config.SuccessThreshold) {
				cb.transitionToClosed()
			}
		} else {
			// 任何失败都重新打开熔断器
			cb.transitionToOpen()
		}
	}
}

// transitionToOpen 转换到打开状态
func (cb *CircuitBreaker) transitionToOpen() {
	cb.state = StateOpen
	cb.lastStateChange = time.Now()
	cb.metrics.State = StateOpen
	cb.metrics.StateChangeTime = time.Now()
}

// transitionToHalfOpen 转换到半开状态
func (cb *CircuitBreaker) transitionToHalfOpen() {
	cb.state = StateHalfOpen
	cb.lastStateChange = time.Now()
	cb.metrics.State = StateHalfOpen
	cb.metrics.StateChangeTime = time.Now()
	atomic.StoreInt32(&cb.halfOpenCalls, 0)
}

// transitionToClosed 转换到关闭状态
func (cb *CircuitBreaker) transitionToClosed() {
	cb.state = StateClosed
	cb.lastStateChange = time.Now()
	cb.metrics.State = StateClosed
	cb.metrics.StateChangeTime = time.Now()
	atomic.StoreInt64(&cb.metrics.ConsecutiveFailures, 0)
	atomic.StoreInt64(&cb.metrics.ConsecutiveSuccess, 0)
}

// GetState 获取当前状态
func (cb *CircuitBreaker) GetState() CircuitState {
	cb.mutex.RLock()
	defer cb.mutex.RUnlock()
	return cb.state
}

// GetMetrics 获取指标
func (cb *CircuitBreaker) GetMetrics() *CircuitBreakerMetrics {
	cb.mutex.RLock()
	defer cb.mutex.RUnlock()

	// 返回指标的副本
	metrics := *cb.metrics
	metrics.State = cb.state
	metrics.StateChangeTime = cb.lastStateChange

	return &metrics
}

// ForceOpen 强制打开熔断器
func (cb *CircuitBreaker) ForceOpen() {
	cb.mutex.Lock()
	defer cb.mutex.Unlock()
	cb.transitionToOpen()
}

// ForceClose 强制关闭熔断器
func (cb *CircuitBreaker) ForceClose() {
	cb.mutex.Lock()
	defer cb.mutex.Unlock()
	cb.transitionToClosed()
}

// Reset 重置熔断器
func (cb *CircuitBreaker) Reset() {
	cb.mutex.Lock()
	defer cb.mutex.Unlock()

	cb.state = StateClosed
	cb.lastStateChange = time.Now()
	cb.metrics = &CircuitBreakerMetrics{
		State:           StateClosed,
		StateChangeTime: time.Now(),
	}
	atomic.StoreInt32(&cb.halfOpenCalls, 0)
}

// IsHealthy 检查熔断器是否健康
func (cb *CircuitBreaker) IsHealthy() bool {
	if !cb.config.Enabled {
		return true
	}

	state := cb.GetState()
	return state == StateClosed
}

// GetSuccessRate 获取成功率
func (cb *CircuitBreaker) GetSuccessRate() float64 {
	cb.mutex.RLock()
	defer cb.mutex.RUnlock()

	total := cb.metrics.TotalRequests
	if total == 0 {
		return 1.0
	}

	success := cb.metrics.SuccessfulRequests
	return float64(success) / float64(total)
}

// CircuitBreakerManager 熔断器管理器
type CircuitBreakerManager struct {
	circuitBreakers map[string]*CircuitBreaker
	mutex           sync.RWMutex
	config          *CircuitBreakerConfig
}

// NewCircuitBreakerManager 创建熔断器管理器
func NewCircuitBreakerManager(config *CircuitBreakerConfig) *CircuitBreakerManager {
	if config == nil {
		config = DefaultCircuitBreakerConfig()
	}

	return &CircuitBreakerManager{
		circuitBreakers: make(map[string]*CircuitBreaker),
		config:         config,
	}
}

// GetCircuitBreaker 获取熔断器
func (m *CircuitBreakerManager) GetCircuitBreaker(name string) *CircuitBreaker {
	m.mutex.RLock()
	cb, exists := m.circuitBreakers[name]
	m.mutex.RUnlock()

	if !exists {
		m.mutex.Lock()
		// 双重检查
		if cb, exists = m.circuitBreakers[name]; !exists {
			cb = NewCircuitBreaker(name, m.config)
			m.circuitBreakers[name] = cb
		}
		m.mutex.Unlock()
	}

	return cb
}

// GetAllMetrics 获取所有熔断器指标
func (m *CircuitBreakerManager) GetAllMetrics() map[string]*CircuitBreakerMetrics {
	m.mutex.RLock()
	defer m.mutex.RUnlock()

	metrics := make(map[string]*CircuitBreakerMetrics)
	for name, cb := range m.circuitBreakers {
		metrics[name] = cb.GetMetrics()
	}

	return metrics
}

// GetHealthyCircuitBreakers 获取健康的熔断器列表
func (m *CircuitBreakerManager) GetHealthyCircuitBreakers() []string {
	m.mutex.RLock()
	defer m.mutex.RUnlock()

	var healthy []string
	for name, cb := range m.circuitBreakers {
		if cb.IsHealthy() {
			healthy = append(healthy, name)
		}
	}

	return healthy
}

// Shutdown 关闭所有熔断器
func (m *CircuitBreakerManager) Shutdown() {
	m.mutex.Lock()
	defer m.mutex.Unlock()

	for _, cb := range m.circuitBreakers {
		cb.cancel()
	}
}