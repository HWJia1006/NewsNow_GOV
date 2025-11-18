package newsnow

import (
	"encoding/json"
	"sync"
	"time"
)

// MetricsCollector 指标收集器接口
type MetricsCollector interface {
	RecordRequest(sourceID string, duration time.Duration, success bool, statusCode int)
	RecordError(sourceID string, errorType string, details string)
	GetSourceMetrics(sourceID string) SourceMetrics
	GetAllMetrics() map[string]SourceMetrics
	GetGlobalMetrics() GlobalMetrics
	Reset()
	ExportJSON() ([]byte, error)
}

// SourceMetrics 源指标
type SourceMetrics struct {
	SourceID         string    `json:"source_id"`
	TotalRequests    int64     `json:"total_requests"`
	SuccessRequests  int64     `json:"success_requests"`
	FailedRequests   int64     `json:"failed_requests"`
	SuccessRate      float64   `json:"success_rate"`
	AverageLatency   string    `json:"average_latency"`
	MinLatency       string    `json:"min_latency"`
	MaxLatency       string    `json:"max_latency"`
	LastRequestTime  time.Time `json:"last_request_time"`
	LastSuccessTime  time.Time `json:"last_success_time"`
	LastErrorTime    time.Time `json:"last_error_time"`
	ErrorCount       map[string]int64 `json:"error_count"`
	StatusCodeCount  map[int]int64    `json:"status_code_count"`
}

// GlobalMetrics 全局指标
type GlobalMetrics struct {
	TotalSources       int                    `json:"total_sources"`
	TotalRequests      int64                  `json:"total_requests"`
	TotalSuccesses     int64                  `json:"total_successes"`
	TotalFailures      int64                  `json:"total_failures"`
	GlobalSuccessRate  float64                `json:"global_success_rate"`
	GlobalAverageLatency string               `json:"global_average_latency"`
	HealthStatus       map[string]string      `json:"health_status"`
	TopErrors          []ErrorStat            `json:"top_errors"`
	PerformanceByHour  map[string]float64     `json:"performance_by_hour"`
	MemoryUsage        int64                  `json:"memory_usage_bytes"`
}

// ErrorStat 错误统计
type ErrorStat struct {
	ErrorType string `json:"error_type"`
	Count     int64  `json:"count"`
	LastOccur time.Time `json:"last_occur"`
}

// DetailedMetricsCollector 详细指标收集器
type DetailedMetricsCollector struct {
	mutex    sync.RWMutex
	metrics  map[string]*sourceMetricsInternal
	global   *globalMetricsInternal
	startTime time.Time
}

// sourceMetricsInternal 内部源指标
type sourceMetricsInternal struct {
	sourceID           string
	totalRequests      int64
	successRequests    int64
	failedRequests     int64
	totalLatency       time.Duration
	minLatency         time.Duration
	maxLatency         time.Duration
	lastRequestTime    time.Time
	lastSuccessTime    time.Time
	lastErrorTime      time.Time
	errorCount         map[string]int64
	statusCodeCount    map[int]int64
	mutex              sync.RWMutex
}

// globalMetricsInternal 内部全局指标
type globalMetricsInternal struct {
	totalRequests      int64
	totalSuccesses     int64
	totalFailures      int64
	totalLatency       time.Duration
	performanceByHour  map[string][]time.Duration
	mutex              sync.RWMutex
}

// NewDetailedMetricsCollector 创建详细指标收集器
func NewDetailedMetricsCollector() *DetailedMetricsCollector {
	return &DetailedMetricsCollector{
		metrics:   make(map[string]*sourceMetricsInternal),
		global:    &globalMetricsInternal{
			performanceByHour: make(map[string][]time.Duration),
		},
		startTime: time.Now(),
	}
}

// RecordRequest 记录请求指标
func (c *DetailedMetricsCollector) RecordRequest(sourceID string, duration time.Duration, success bool, statusCode int) {
	// 更新源指标
	c.getOrCreateSourceMetrics(sourceID).recordRequest(duration, success, statusCode)

	// 更新全局指标
	c.recordGlobalRequest(duration, success)
}

// RecordError 记录错误指标
func (c *DetailedMetricsCollector) RecordError(sourceID string, errorType string, details string) {
	sourceMetrics := c.getOrCreateSourceMetrics(sourceID)
	sourceMetrics.recordError(errorType)
}

// getOrCreateSourceMetrics 获取或创建源指标
func (c *DetailedMetricsCollector) getOrCreateSourceMetrics(sourceID string) *sourceMetricsInternal {
	c.mutex.Lock()
	defer c.mutex.Unlock()

	if metrics, exists := c.metrics[sourceID]; exists {
		return metrics
	}

	metrics := &sourceMetricsInternal{
		sourceID:        sourceID,
		minLatency:      durationMax, // 初始化为最大值
		errorCount:      make(map[string]int64),
		statusCodeCount: make(map[int]int64),
	}
	c.metrics[sourceID] = metrics
	return metrics
}

// recordRequest 记录请求（内部方法）
func (sm *sourceMetricsInternal) recordRequest(duration time.Duration, success bool, statusCode int) {
	sm.mutex.Lock()
	defer sm.mutex.Unlock()

	now := time.Now()
	sm.totalRequests++
	sm.totalLatency += duration
	sm.lastRequestTime = now

	// 更新最小和最大延迟
	if duration < sm.minLatency {
		sm.minLatency = duration
	}
	if duration > sm.maxLatency {
		sm.maxLatency = duration
	}

	if success {
		sm.successRequests++
		sm.lastSuccessTime = now
	} else {
		sm.failedRequests++
		sm.lastErrorTime = now
	}

	// 统计状态码
	sm.statusCodeCount[statusCode]++
}

// recordError 记录错误（内部方法）
func (sm *sourceMetricsInternal) recordError(errorType string) {
	sm.mutex.Lock()
	defer sm.mutex.Unlock()

	sm.errorCount[errorType]++
	sm.lastErrorTime = time.Now()
}

// recordGlobalRequest 记录全局请求
func (c *DetailedMetricsCollector) recordGlobalRequest(duration time.Duration, success bool) {
	c.global.mutex.Lock()
	defer c.global.mutex.Unlock()

	c.global.totalRequests++
	c.global.totalLatency += duration

	if success {
		c.global.totalSuccesses++
	} else {
		c.global.totalFailures++
	}

	// 按小时记录性能
	hourKey := time.Now().Format("2006-01-02-15")
	c.global.performanceByHour[hourKey] = append(c.global.performanceByHour[hourKey], duration)
}

// GetSourceMetrics 获取源指标
func (c *DetailedMetricsCollector) GetSourceMetrics(sourceID string) SourceMetrics {
	c.mutex.RLock()
	internalMetrics, exists := c.metrics[sourceID]
	c.mutex.RUnlock()

	if !exists {
		return SourceMetrics{SourceID: sourceID}
	}

	internalMetrics.mutex.RLock()
	defer internalMetrics.mutex.RUnlock()

	successRate := float64(0)
	if internalMetrics.totalRequests > 0 {
		successRate = float64(internalMetrics.successRequests) / float64(internalMetrics.totalRequests) * 100
	}

	averageLatency := time.Duration(0)
	if internalMetrics.totalRequests > 0 {
		averageLatency = time.Duration(int64(internalMetrics.totalLatency) / internalMetrics.totalRequests)
	}

	return SourceMetrics{
		SourceID:        internalMetrics.sourceID,
		TotalRequests:   internalMetrics.totalRequests,
		SuccessRequests: internalMetrics.successRequests,
		FailedRequests:  internalMetrics.failedRequests,
		SuccessRate:     successRate,
		AverageLatency:  averageLatency.String(),
		MinLatency:      internalMetrics.minLatency.String(),
		MaxLatency:      internalMetrics.maxLatency.String(),
		LastRequestTime: internalMetrics.lastRequestTime,
		LastSuccessTime: internalMetrics.lastSuccessTime,
		LastErrorTime:   internalMetrics.lastErrorTime,
		ErrorCount:      copyMap(internalMetrics.errorCount),
		StatusCodeCount: copyIntMap(internalMetrics.statusCodeCount),
	}
}

// GetAllMetrics 获取所有源指标
func (c *DetailedMetricsCollector) GetAllMetrics() map[string]SourceMetrics {
	c.mutex.RLock()
	defer c.mutex.RUnlock()

	result := make(map[string]SourceMetrics)
	for sourceID := range c.metrics {
		result[sourceID] = c.GetSourceMetrics(sourceID)
	}

	return result
}

// GetGlobalMetrics 获取全局指标
func (c *DetailedMetricsCollector) GetGlobalMetrics() GlobalMetrics {
	c.global.mutex.RLock()
	totalRequests := c.global.totalRequests
	totalSuccesses := c.global.totalSuccesses
	totalFailures := c.global.totalFailures
	totalLatency := c.global.totalLatency
	performanceByHour := copyDurationSliceMap(c.global.performanceByHour)
	c.global.mutex.RUnlock()

	globalSuccessRate := float64(0)
	if totalRequests > 0 {
		globalSuccessRate = float64(totalSuccesses) / float64(totalRequests) * 100
	}

	globalAverageLatency := time.Duration(0)
	if totalRequests > 0 {
		globalAverageLatency = time.Duration(int64(totalLatency) / totalRequests)
	}

	// 计算健康状态
	healthStatus := c.calculateHealthStatus()

	// 获取热门错误
	topErrors := c.getTopErrors()

	// 计算按小时的性能
	performanceByHourAvg := c.calculateHourlyPerformance(performanceByHour)

	return GlobalMetrics{
		TotalSources:        len(c.metrics),
		TotalRequests:       totalRequests,
		TotalSuccesses:      totalSuccesses,
		TotalFailures:       totalFailures,
		GlobalSuccessRate:   globalSuccessRate,
		GlobalAverageLatency: globalAverageLatency.String(),
		HealthStatus:        healthStatus,
		TopErrors:           topErrors,
		PerformanceByHour:   performanceByHourAvg,
		MemoryUsage:         c.estimateMemoryUsage(),
	}
}

// calculateHealthStatus 计算健康状态
func (c *DetailedMetricsCollector) calculateHealthStatus() map[string]string {
	c.mutex.RLock()
	defer c.mutex.RUnlock()

	healthStatus := make(map[string]string)
	now := time.Now()

	for sourceID, metrics := range c.metrics {
		metrics.mutex.RLock()

		// 检查最后请求时间
		if metrics.lastRequestTime.IsZero() {
			healthStatus[sourceID] = "unknown"
		} else if now.Sub(metrics.lastRequestTime) > 5*time.Minute {
			healthStatus[sourceID] = "stale"
		} else if now.Sub(metrics.lastErrorTime) < time.Minute {
			healthStatus[sourceID] = "error"
		} else if metrics.totalRequests > 0 {
			successRate := float64(metrics.successRequests) / float64(metrics.totalRequests)
			if successRate >= 0.95 {
				healthStatus[sourceID] = "healthy"
			} else if successRate >= 0.8 {
				healthStatus[sourceID] = "degraded"
			} else {
				healthStatus[sourceID] = "unhealthy"
			}
		} else {
			healthStatus[sourceID] = "unknown"
		}

		metrics.mutex.RUnlock()
	}

	return healthStatus
}

// getTopErrors 获取热门错误
func (c *DetailedMetricsCollector) getTopErrors() []ErrorStat {
	errorCounts := make(map[string]int64)
	errorTimes := make(map[string]time.Time)

	c.mutex.RLock()
	for _, metrics := range c.metrics {
		metrics.mutex.RLock()
		for errorType, count := range metrics.errorCount {
			errorCounts[errorType] += count
			if lastTime, exists := errorTimes[errorType]; !exists || metrics.lastErrorTime.After(lastTime) {
				errorTimes[errorType] = metrics.lastErrorTime
			}
		}
		metrics.mutex.RUnlock()
	}
	c.mutex.RUnlock()

	// 排序并返回前10个错误
	topErrors := make([]ErrorStat, 0, min(10, len(errorCounts)))
	for errorType, count := range errorCounts {
		topErrors = append(topErrors, ErrorStat{
			ErrorType: errorType,
			Count:     count,
			LastOccur: errorTimes[errorType],
		})
	}

	// 简单排序（实际实现中应该按count排序）
	if len(topErrors) > 10 {
		topErrors = topErrors[:10]
	}

	return topErrors
}

// calculateHourlyPerformance 计算按小时的性能
func (c *DetailedMetricsCollector) calculateHourlyPerformance(performanceByHour map[string][]time.Duration) map[string]float64 {
	result := make(map[string]float64)

	for hour, durations := range performanceByHour {
		if len(durations) == 0 {
			continue
		}

		var total time.Duration
		for _, d := range durations {
			total += d
		}
		average := float64(total) / float64(len(durations)) / float64(time.Millisecond)
		result[hour] = average
	}

	return result
}

// estimateMemoryUsage 估算内存使用量
func (c *DetailedMetricsCollector) estimateMemoryUsage() int64 {
	// 简单的内存估算
	baseSize := int64(1024) // 1KB 基础大小
	perSource := int64(512) // 每个源512字节
	perRequest := int64(64) // 每个请求64字节

	c.mutex.RLock()
	totalRequests := c.global.totalRequests
	sourceCount := len(c.metrics)
	c.mutex.RUnlock()

	return baseSize + int64(sourceCount)*perSource + totalRequests*perRequest
}

// Reset 重置所有指标
func (c *DetailedMetricsCollector) Reset() {
	c.mutex.Lock()
	defer c.mutex.Unlock()

	c.metrics = make(map[string]*sourceMetricsInternal)
	c.global = &globalMetricsInternal{
		performanceByHour: make(map[string][]time.Duration),
	}
	c.startTime = time.Now()
}

// ExportJSON 导出为JSON
func (c *DetailedMetricsCollector) ExportJSON() ([]byte, error) {
	data := map[string]interface{}{
		"timestamp":       time.Now(),
		"uptime":          time.Since(c.startTime).String(),
		"global_metrics":  c.GetGlobalMetrics(),
		"source_metrics":  c.GetAllMetrics(),
	}

	return json.MarshalIndent(data, "", "  ")
}

// 辅助函数
func copyMap(m map[string]int64) map[string]int64 {
	result := make(map[string]int64)
	for k, v := range m {
		result[k] = v
	}
	return result
}

func copyIntMap(m map[int]int64) map[int]int64 {
	result := make(map[int]int64)
	for k, v := range m {
		result[k] = v
	}
	return result
}

func copyDurationSliceMap(m map[string][]time.Duration) map[string][]time.Duration {
	result := make(map[string][]time.Duration)
	for k, v := range m {
		slice := make([]time.Duration, len(v))
		copy(slice, v)
		result[k] = slice
	}
	return result
}

var durationMax = time.Hour * 24 // 24小时作为最大延迟值

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}