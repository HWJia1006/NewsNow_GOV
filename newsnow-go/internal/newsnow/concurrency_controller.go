package newsnow

import (
	"context"
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

// ConcurrencyController 并发控制器
type ConcurrencyController struct {
	// 全局控制
	globalSemaphore   chan struct{}
	globalMaxConcurrency int

	// 源级别控制
	sourceSemaphores map[string]chan struct{}
	sourceLimits    map[string]int
	sourceMutex     sync.RWMutex

	// 请求队列
	requestQueue    chan *RequestTask
	workerPool      []*Worker

	// 统计信息
	activeRequests  int64
	totalRequests   int64
	rejectedRequests int64

	// 配置
	config *ConcurrencyConfig

	// 控制
	ctx    context.Context
	cancel context.CancelFunc
	wg     sync.WaitGroup
}

// ConcurrencyConfig 并发控制配置
type ConcurrencyConfig struct {
	GlobalMaxConcurrency int           `json:"global_max_concurrency"`
	WorkerCount          int           `json:"worker_count"`
	QueueSize            int           `json:"queue_size"`
	DefaultSourceLimit   int           `json:"default_source_limit"`
	SourceLimits         map[string]int `json:"source_limits"`
	BackpressureEnabled  bool          `json:"backpressure_enabled"`
	BackpressureThreshold float64     `json:"backpressure_threshold"`
}

// RequestTask 请求任务
type RequestTask struct {
	ID       string
	SourceID string
	Function func() (interface{}, error)
	ResultCh chan *TaskResult
	Timeout  time.Duration
}

// TaskResult 任务结果
type TaskResult struct {
	Result interface{}
	Error  error
	Duration time.Duration
}

// Worker 工作器
type Worker struct {
	ID       int
	taskCh   chan *RequestTask
	controller *ConcurrencyController
}

// DefaultConcurrencyConfig 返回默认并发控制配置
func DefaultConcurrencyConfig() *ConcurrencyConfig {
	sourceLimits := map[string]int{
		// 社交媒体源：限制较严格
		"weibo":      3,
		"zhihu":      2,
		"bilibili":   3,
		"douyin":     2,

		// 技术站点：中等限制
		"github":     5,
		"v2ex":       3,
		"hackernews": 3,
		"juejin":     4,

		// 新闻源：较高限制
		"thepaper":   8,
		"sspai":      6,
		"ithome":     7,

		// 金融数据源：严格控制
		"xueqiu":     2,
		"wallstreetcn": 3,
		"cls":        2,

		// 大型平台：高限制
		"baidu":      10,
		"toutiao":    8,
	}

	return &ConcurrencyConfig{
		GlobalMaxConcurrency:    50,                // 全局最大并发数
		WorkerCount:             10,                // 工作器数量
		QueueSize:               200,               // 队列大小
		DefaultSourceLimit:      5,                 // 默认源级别限制
		SourceLimits:            sourceLimits,
		BackpressureEnabled:     true,              // 启用背压控制
		BackpressureThreshold:   0.8,               // 背压阈值（80%）
	}
}

// NewConcurrencyController 创建并发控制器
func NewConcurrencyController(config *ConcurrencyConfig) *ConcurrencyController {
	if config == nil {
		config = DefaultConcurrencyConfig()
	}

	ctx, cancel := context.WithCancel(context.Background())

	cc := &ConcurrencyController{
		globalSemaphore:      make(chan struct{}, config.GlobalMaxConcurrency),
		globalMaxConcurrency: config.GlobalMaxConcurrency,
		sourceSemaphores:     make(map[string]chan struct{}),
		sourceLimits:         make(map[string]int),
		requestQueue:         make(chan *RequestTask, config.QueueSize),
		config:              config,
		ctx:                 ctx,
		cancel:              cancel,
	}

	// 初始化源级别限制
	for sourceID, limit := range config.SourceLimits {
		cc.sourceLimits[sourceID] = limit
		cc.sourceSemaphores[sourceID] = make(chan struct{}, limit)
	}

	// 启动工作器池
	cc.startWorkerPool()

	return cc
}

// startWorkerPool 启动工作器池
func (cc *ConcurrencyController) startWorkerPool() {
	for i := 0; i < cc.config.WorkerCount; i++ {
		worker := &Worker{
			ID:         i,
			taskCh:     make(chan *RequestTask),
			controller: cc,
		}
		cc.workerPool = append(cc.workerPool, worker)
		cc.wg.Add(1)
		go worker.start()
	}
}

// start 工作器启动
func (w *Worker) start() {
	defer w.controller.wg.Done()

	for {
		select {
		case <-w.controller.ctx.Done():
			return
		case task := <-w.controller.requestQueue:
			w.processTask(task)
		}
	}
}

// processTask 处理任务
func (w *Worker) processTask(task *RequestTask) {
	startTime := time.Now()

	// 设置超时上下文
	ctx := context.Background()
	if task.Timeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, task.Timeout)
		defer cancel()
	}

	// 执行任务
	result := &TaskResult{}

	// 使用channel来支持超时控制
	resultCh := make(chan struct {
		result interface{}
		err    error
	}, 1)

	go func() {
		res, err := task.Function()
		select {
		case resultCh <- struct {
			result interface{}
			err    error
		}{res, err}:
		case <-ctx.Done():
			// 超时，不发送结果
		}
	}()

	select {
	case <-ctx.Done():
		result.Error = fmt.Errorf("task timeout after %v", task.Timeout)
	case res := <-resultCh:
		result.Result = res.result
		result.Error = res.err
	}

	result.Duration = time.Since(startTime)

	// 发送结果
	if task.ResultCh != nil {
		select {
		case task.ResultCh <- result:
		case <-ctx.Done():
			// 结果通道阻塞，记录日志
		default:
			// 通道已满或已关闭
		}
	}

	// 释放资源
	w.controller.releaseSourceSemaphore(task.SourceID)
	w.controller.releaseGlobalSemaphore()
	atomic.AddInt64(&w.controller.activeRequests, -1)
}

// Submit 提交任务
func (cc *ConcurrencyController) Submit(sourceID string, fn func() (interface{}, error), timeout time.Duration) (*TaskResult, error) {
	// 检查背压
	if cc.config.BackpressureEnabled {
		if !cc.checkBackpressure() {
			atomic.AddInt64(&cc.rejectedRequests, 1)
			return nil, fmt.Errorf("system overloaded (backpressure active)")
		}
	}

	// 获取全局信号量
	if !cc.acquireGlobalSemaphore() {
		atomic.AddInt64(&cc.rejectedRequests, 1)
		return nil, fmt.Errorf("global concurrency limit exceeded")
	}

	// 获取源级别信号量
	if !cc.acquireSourceSemaphore(sourceID) {
		cc.releaseGlobalSemaphore()
		atomic.AddInt64(&cc.rejectedRequests, 1)
		return nil, fmt.Errorf("source %s concurrency limit exceeded", sourceID)
	}

	// 创建任务
	task := &RequestTask{
		ID:       fmt.Sprintf("%s-%d", sourceID, time.Now().UnixNano()),
		SourceID: sourceID,
		Function: fn,
		ResultCh: make(chan *TaskResult, 1),
		Timeout:  timeout,
	}

	// 增加活跃请求计数
	atomic.AddInt64(&cc.activeRequests, 1)
	atomic.AddInt64(&cc.totalRequests, 1)

	// 提交任务到队列
	select {
	case cc.requestQueue <- task:
		// 任务已提交，等待结果
		select {
		case result := <-task.ResultCh:
			return result, nil
		case <-time.After(timeout + 5*time.Second):
			return nil, fmt.Errorf("task execution timeout")
		}
	case <-cc.ctx.Done():
		cc.releaseSourceSemaphore(sourceID)
		cc.releaseGlobalSemaphore()
		atomic.AddInt64(&cc.activeRequests, -1)
		return nil, fmt.Errorf("controller shutdown")
	default:
		// 队列已满
		cc.releaseSourceSemaphore(sourceID)
		cc.releaseGlobalSemaphore()
		atomic.AddInt64(&cc.activeRequests, -1)
		atomic.AddInt64(&cc.rejectedRequests, 1)
		return nil, fmt.Errorf("request queue is full")
	}
}

// checkBackpressure 检查背压
func (cc *ConcurrencyController) checkBackpressure() bool {
	if !cc.config.BackpressureEnabled {
		return true
	}

	currentLoad := float64(atomic.LoadInt64(&cc.activeRequests)) / float64(cc.config.GlobalMaxConcurrency)
	return currentLoad < cc.config.BackpressureThreshold
}

// acquireGlobalSemaphore 获取全局信号量
func (cc *ConcurrencyController) acquireGlobalSemaphore() bool {
	select {
	case cc.globalSemaphore <- struct{}{}:
		return true
	default:
		return false
	}
}

// releaseGlobalSemaphore 释放全局信号量
func (cc *ConcurrencyController) releaseGlobalSemaphore() {
	select {
	case <-cc.globalSemaphore:
	default:
	}
}

// acquireSourceSemaphore 获取源级别信号量
func (cc *ConcurrencyController) acquireSourceSemaphore(sourceID string) bool {
	cc.sourceMutex.RLock()
	semaphore, exists := cc.sourceSemaphores[sourceID]
	cc.sourceMutex.RUnlock()

	if !exists {
		cc.sourceMutex.Lock()
		// 双重检查
		if semaphore, exists = cc.sourceSemaphores[sourceID]; !exists {
			limit := cc.config.DefaultSourceLimit
			if l, ok := cc.sourceLimits[sourceID]; ok {
				limit = l
			}
			semaphore = make(chan struct{}, limit)
			cc.sourceSemaphores[sourceID] = semaphore
			cc.sourceLimits[sourceID] = limit
		}
		cc.sourceMutex.Unlock()
	}

	select {
	case semaphore <- struct{}{}:
		return true
	default:
		return false
	}
}

// releaseSourceSemaphore 释放源级别信号量
func (cc *ConcurrencyController) releaseSourceSemaphore(sourceID string) {
	cc.sourceMutex.RLock()
	semaphore, exists := cc.sourceSemaphores[sourceID]
	cc.sourceMutex.RUnlock()

	if exists {
		select {
		case <-semaphore:
		default:
		}
	}
}

// GetStats 获取统计信息
func (cc *ConcurrencyController) GetStats() map[string]interface{} {
	cc.sourceMutex.RLock()
	defer cc.sourceMutex.RUnlock()

	stats := map[string]interface{}{
		"active_requests":     atomic.LoadInt64(&cc.activeRequests),
		"total_requests":      atomic.LoadInt64(&cc.totalRequests),
		"rejected_requests":   atomic.LoadInt64(&cc.rejectedRequests),
		"global_capacity":     cc.config.GlobalMaxConcurrency,
		"global_available":    len(cc.globalSemaphore),
		"queue_size":          len(cc.requestQueue),
		"queue_capacity":      cc.config.QueueSize,
		"worker_count":        cc.config.WorkerCount,
		"backpressure_active": !cc.checkBackpressure(),
		"source_limits":       make(map[string]interface{}),
	}

	// 源级别统计
	for sourceID, semaphore := range cc.sourceSemaphores {
		limit := cc.sourceLimits[sourceID]
		used := len(semaphore)
		stats["source_limits"].(map[string]interface{})[sourceID] = map[string]interface{}{
			"limit":     limit,
			"used":      used,
			"available": limit - used,
		}
	}

	return stats
}

// UpdateSourceLimit 更新源级别并发限制
func (cc *ConcurrencyController) UpdateSourceLimit(sourceID string, limit int) {
	cc.sourceMutex.Lock()
	defer cc.sourceMutex.Unlock()

	cc.sourceLimits[sourceID] = limit

	if semaphore, exists := cc.sourceSemaphores[sourceID]; exists {
		// 创建新的信号量
		newSemaphore := make(chan struct{}, limit)

		// 如果新限制更大，复制现有信号量状态
		if limit > cap(semaphore) {
			for i := 0; i < len(semaphore) && i < limit; i++ {
				newSemaphore <- struct{}{}
			}
		}

		cc.sourceSemaphores[sourceID] = newSemaphore
	}
}

// Shutdown 优雅关闭
func (cc *ConcurrencyController) Shutdown(timeout time.Duration) error {
	cc.cancel()

	done := make(chan struct{})
	go func() {
		cc.wg.Wait()
		close(done)
	}()

	select {
	case <-done:
		return nil
	case <-time.After(timeout):
		return fmt.Errorf("shutdown timeout after %v", timeout)
	}
}