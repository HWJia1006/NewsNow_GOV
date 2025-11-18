package model

import (
	"sync"
	"time"
)

// FrontendCache 前端内存缓存接口（模拟前端的 cacheSources Map）
type FrontendCache struct {
	mu    sync.RWMutex
	items map[string]*CacheEntry
	ttl   time.Duration
}

// CacheEntry 缓存条目
type CacheEntry struct {
	Data       interface{}
	ExpiresAt  time.Time
	CreatedAt  time.Time
}

// NewFrontendCache 创建前端缓存实例
func NewFrontendCache(ttl time.Duration) *FrontendCache {
	return &FrontendCache{
		items: make(map[string]*CacheEntry),
		ttl:   ttl,
	}
}

// Set 设置缓存（模拟前端 cacheSources.set）
func (fc *FrontendCache) Set(id string, data interface{}) {
	fc.mu.Lock()
	defer fc.mu.Unlock()

	fc.items[id] = &CacheEntry{
		Data:      data,
		ExpiresAt: time.Now().Add(fc.ttl),
		CreatedAt: time.Now(),
	}
}

// Get 获取缓存（模拟前端 cacheSources.get）
func (fc *FrontendCache) Get(id string) (interface{}, bool) {
	fc.mu.RLock()
	defer fc.mu.RUnlock()

	entry, exists := fc.items[id]
	if !exists {
		return nil, false
	}

	// 检查是否过期
	if time.Now().After(entry.ExpiresAt) {
		// 异步删除过期条目
		go func() {
			fc.mu.Lock()
			delete(fc.items, id)
			fc.mu.Unlock()
		}()
		return nil, false
	}

	return entry.Data, true
}

// Has 检查是否存在缓存（模拟前端 cacheSources.has）
func (fc *FrontendCache) Has(id string) bool {
	fc.mu.RLock()
	defer fc.mu.RUnlock()

	entry, exists := fc.items[id]
	if !exists {
		return false
	}

	// 检查是否过期
	if time.Now().After(entry.ExpiresAt) {
		return false
	}

	return true
}

// Delete 删除缓存
func (fc *FrontendCache) Delete(id string) {
	fc.mu.Lock()
	defer fc.mu.Unlock()
	delete(fc.items, id)
}

// Clear 清空所有缓存
func (fc *FrontendCache) Clear() {
	fc.mu.Lock()
	defer fc.mu.Unlock()
	fc.items = make(map[string]*CacheEntry)
}

// CleanupExpired 清理过期条目
func (fc *FrontendCache) CleanupExpired() {
	fc.mu.Lock()
	defer fc.mu.Unlock()

	now := time.Now()
	for id, entry := range fc.items {
		if now.After(entry.ExpiresAt) {
			delete(fc.items, id)
		}
	}
}

// Size 获取缓存大小
func (fc *FrontendCache) Size() int {
	fc.mu.RLock()
	defer fc.mu.RUnlock()
	return len(fc.items)
}

// GetStats 获取缓存统计
func (fc *FrontendCache) GetStats() map[string]interface{} {
	fc.mu.RLock()
	defer fc.mu.RUnlock()

	validEntries := 0
	now := time.Now()
	for _, entry := range fc.items {
		if now.Before(entry.ExpiresAt) {
			validEntries++
		}
	}

	return map[string]interface{}{
		"total_entries":   len(fc.items),
		"valid_entries":   validEntries,
		"expired_entries": len(fc.items) - validEntries,
		"ttl_minutes":     fc.ttl.Minutes(),
	}
}

// BatchSet 批量设置缓存
func (fc *FrontendCache) BatchSet(items map[string]interface{}) {
	fc.mu.Lock()
	defer fc.mu.Unlock()

	now := time.Now()
	for id, data := range items {
		fc.items[id] = &CacheEntry{
			Data:      data,
			ExpiresAt: now.Add(fc.ttl),
			CreatedAt: now,
		}
	}
}

// BatchGet 批量获取缓存
func (fc *FrontendCache) BatchGet(ids []string) map[string]interface{} {
	fc.mu.RLock()
	defer fc.mu.RUnlock()

	result := make(map[string]interface{})
	now := time.Now()

	for _, id := range ids {
		entry, exists := fc.items[id]
		if exists && now.Before(entry.ExpiresAt) {
			result[id] = entry.Data
		}
	}

	return result
}