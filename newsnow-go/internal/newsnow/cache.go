package newsnow

import (
	"crypto/md5"
	"encoding/hex"
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

// CacheItem 缓存项
type CacheItem struct {
	Data      interface{}
	Timestamp time.Time
	TTL       time.Duration
	Key       string
}

// IsExpired 检查缓存项是否过期
func (ci *CacheItem) IsExpired() bool {
	return time.Since(ci.Timestamp) > ci.TTL
}

// IntelligentCache 智能缓存系统
type IntelligentCache struct {
	items map[string]*CacheItem
	mutex sync.RWMutex

	// 配置
	maxSize    int
	defaultTTL time.Duration
	cleanupInterval time.Duration

	// 统计
	hits        int64
	misses      int64
	evictions   int64

	// 清理
	stopCleanup chan struct{}
	wg          sync.WaitGroup
}

// CacheConfig 缓存配置
type CacheConfig struct {
	MaxSize         int           `json:"max_size"`
	DefaultTTL      time.Duration `json:"default_ttl"`
	CleanupInterval time.Duration `json:"cleanup_interval"`
	EnableStats     bool          `json:"enable_stats"`
}

// DefaultCacheConfig 默认缓存配置
func DefaultCacheConfig() *CacheConfig {
	return &CacheConfig{
		MaxSize:         1000,
		DefaultTTL:      5 * time.Minute,
		CleanupInterval: 10 * time.Minute,
		EnableStats:     true,
	}
}

// NewIntelligentCache 创建智能缓存
func NewIntelligentCache(config *CacheConfig) *IntelligentCache {
	if config == nil {
		config = DefaultCacheConfig()
	}

	cache := &IntelligentCache{
		items:           make(map[string]*CacheItem),
		maxSize:         config.MaxSize,
		defaultTTL:      config.DefaultTTL,
		cleanupInterval: config.CleanupInterval,
		stopCleanup:     make(chan struct{}),
	}

	// 启动定期清理
	cache.wg.Add(1)
	go cache.cleanupWorker()

	return cache
}

// Set 设置缓存项
func (c *IntelligentCache) Set(key string, data interface{}, ttl ...time.Duration) {
	c.mutex.Lock()
	defer c.mutex.Unlock()

	// 检查是否需要驱逐
	if len(c.items) >= c.maxSize {
		c.evictOldest()
	}

	// 使用自定义TTL或默认TTL
	itemTTL := c.defaultTTL
	if len(ttl) > 0 && ttl[0] > 0 {
		itemTTL = ttl[0]
	}

	c.items[key] = &CacheItem{
		Data:      data,
		Timestamp: time.Now(),
		TTL:       itemTTL,
		Key:       key,
	}
}

// Get 获取缓存项
func (c *IntelligentCache) Get(key string) (interface{}, bool) {
	c.mutex.RLock()
	defer c.mutex.RUnlock()

	item, exists := c.items[key]
	if !exists {
		atomic.AddInt64(&c.misses, 1)
		return nil, false
	}

	// 检查是否过期
	if item.IsExpired() {
		// 异步删除过期项
		go func() {
			c.mutex.Lock()
			delete(c.items, key)
			c.mutex.Unlock()
		}()
		atomic.AddInt64(&c.misses, 1)
		return nil, false
	}

	atomic.AddInt64(&c.hits, 1)
	return item.Data, true
}

// GetWithTTL 获取缓存项和剩余TTL
func (c *IntelligentCache) GetWithTTL(key string) (interface{}, time.Duration, bool) {
	c.mutex.RLock()
	defer c.mutex.RUnlock()

	item, exists := c.items[key]
	if !exists || item.IsExpired() {
		return nil, 0, false
	}

	remainingTTL := item.TTL - time.Since(item.Timestamp)
	if remainingTTL < 0 {
		remainingTTL = 0
	}

	return item.Data, remainingTTL, true
}

// Delete 删除缓存项
func (c *IntelligentCache) Delete(key string) {
	c.mutex.Lock()
	defer c.mutex.Unlock()

	delete(c.items, key)
}

// Clear 清空缓存
func (c *IntelligentCache) Clear() {
	c.mutex.Lock()
	defer c.mutex.Unlock()

	c.items = make(map[string]*CacheItem)
}

// evictOldest 驱逐最旧的缓存项
func (c *IntelligentCache) evictOldest() {
	var oldestKey string
	var oldestTime time.Time

	for key, item := range c.items {
		if oldestKey == "" || item.Timestamp.Before(oldestTime) {
			oldestKey = key
			oldestTime = item.Timestamp
		}
	}

	if oldestKey != "" {
		delete(c.items, oldestKey)
		atomic.AddInt64(&c.evictions, 1)
	}
}

// cleanupWorker 定期清理过期项
func (c *IntelligentCache) cleanupWorker() {
	defer c.wg.Done()

	ticker := time.NewTicker(c.cleanupInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			c.cleanupExpired()
		case <-c.stopCleanup:
			return
		}
	}
}

// cleanupExpired 清理过期项
func (c *IntelligentCache) cleanupExpired() {
	c.mutex.Lock()
	defer c.mutex.Unlock()

	now := time.Now()
	for key, item := range c.items {
		if now.Sub(item.Timestamp) > item.TTL {
			delete(c.items, key)
			atomic.AddInt64(&c.evictions, 1)
		}
	}
}

// GetStats 获取缓存统计信息
func (c *IntelligentCache) GetStats() map[string]interface{} {
	c.mutex.RLock()
	defer c.mutex.RUnlock()

	totalRequests := c.hits + c.misses
	hitRate := float64(0)
	if totalRequests > 0 {
		hitRate = float64(c.hits) / float64(totalRequests) * 100
	}

	return map[string]interface{}{
		"total_items":    len(c.items),
		"max_size":       c.maxSize,
		"hits":           c.hits,
		"misses":         c.misses,
		"evictions":      c.evictions,
		"hit_rate":       fmt.Sprintf("%.2f%%", hitRate),
		"total_requests": totalRequests,
	}
}

// GetExpiredKeys 获取过期的键列表（用于调试）
func (c *IntelligentCache) GetExpiredKeys() []string {
	c.mutex.RLock()
	defer c.mutex.RUnlock()

	var expiredKeys []string
	now := time.Now()

	for key, item := range c.items {
		if now.Sub(item.Timestamp) > item.TTL {
			expiredKeys = append(expiredKeys, key)
		}
	}

	return expiredKeys
}

// Close 关闭缓存
func (c *IntelligentCache) Close() {
	close(c.stopCleanup)
	c.wg.Wait()
}

// GenerateCacheKey 生成缓存键
func GenerateCacheKey(sourceID, url, params string) string {
	key := fmt.Sprintf("%s:%s:%s", sourceID, url, params)
	hash := md5.Sum([]byte(key))
	return hex.EncodeToString(hash[:])
}

// CachedResponse 缓存的HTTP响应
type CachedResponse struct {
	StatusCode int                    `json:"status_code"`
	Headers    map[string][]string    `json:"headers"`
	Body       []byte                 `json:"body"`
	CachedAt   time.Time              `json:"cached_at"`
	RequestURL string                 `json:"request_url"`
}

// IsCacheable 检查响应是否可缓存
func IsCacheable(statusCode int, headers map[string][]string) bool {
	// 只缓存成功的响应
	if statusCode >= 400 {
		return false
	}

	// 检查Cache-Control头
	if cacheControl, exists := headers["Cache-Control"]; exists {
		for _, directive := range cacheControl {
			if directive == "no-store" || directive == "private" {
				return false
			}
		}
	}

	return true
}

// atomic 操作安全的计数器
func atomicAddInt64(ptr *int64, delta int64) {
	// 简单实现，实际应该使用 sync/atomic
	*ptr += delta
}