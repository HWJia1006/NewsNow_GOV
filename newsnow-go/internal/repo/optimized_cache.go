package repo

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"newsnow/internal/model"
	nlog "newsnow/internal/log"
	"go.uber.org/zap"
)

// OptimizedCacheRepo 优化的缓存仓库
type OptimizedCacheRepo struct {
	db      *sql.DB
	enabled bool
	mu      sync.RWMutex

	// 预编译语句
	stmtSet    *sql.Stmt
	stmtGet    *sql.Stmt
	stmtDelete *sql.Stmt

	// 统计信息
	hits   int64
	misses int64
	sets   int64
	errors int64

	// 性能统计
	totalSetTime  int64
	totalGetTime  int64
	setCount     int64
	getCount     int64
}

// CacheResult 缓存结果
type CacheResult struct {
	ID      string         `json:"id"`
	Items   []model.NewsItem `json:"items"`
	Updated int64          `json:"updated"`
	Success bool           `json:"success"`
}

// NewOptimizedCacheRepo 创建优化的缓存仓库
func NewOptimizedCacheRepo(db *sql.DB) (*OptimizedCacheRepo, error) {
	if db == nil {
		return &OptimizedCacheRepo{enabled: false}, nil
	}

	repo := &OptimizedCacheRepo{
		db:      db,
		enabled: true,
	}

	// 预编译SQL语句
	if err := repo.prepareStatements(); err != nil {
		return nil, fmt.Errorf("failed to prepare statements: %w", err)
	}

	nlog.L().Info("optimized cache repository initialized")
	return repo, nil
}

// prepareStatements 预编译SQL语句
func (r *OptimizedCacheRepo) prepareStatements() error {
	var err error

	// 预编译设置缓存语句
	r.stmtSet, err = r.db.Prepare(`
		INSERT INTO caches (id, data, updated)
		VALUES (?, ?, ?)
		ON DUPLICATE KEY UPDATE data = VALUES(data), updated = VALUES(updated)
	`)
	if err != nil {
		return fmt.Errorf("failed to prepare set statement: %w", err)
	}

	// 预编译获取缓存语句
	r.stmtGet, err = r.db.Prepare(`
		SELECT id, data, updated FROM caches WHERE id = ?
	`)
	if err != nil {
		return fmt.Errorf("failed to prepare get statement: %w", err)
	}

	// 预编译删除缓存语句
	r.stmtDelete, err = r.db.Prepare(`
		DELETE FROM caches WHERE id = ?
	`)
	if err != nil {
		return fmt.Errorf("failed to prepare delete statement: %w", err)
	}

	return nil
}

// SetEnabled 设置缓存启用状态
func (r *OptimizedCacheRepo) SetEnabled(enabled bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.enabled = enabled
	nlog.L().Info("cache enabled status changed", zap.Bool("enabled", enabled))
}

// IsEnabled 检查缓存是否启用
func (r *OptimizedCacheRepo) IsEnabled() bool {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.enabled
}

// Set 设置缓存
func (r *OptimizedCacheRepo) Set(id string, items []model.NewsItem) error {
	return r.SetWithContext(context.Background(), id, items)
}

// SetWithContext 带上下文的设置缓存
func (r *OptimizedCacheRepo) SetWithContext(ctx context.Context, id string, items []model.NewsItem) error {
	start := time.Now()
	defer func() {
		duration := time.Since(start).Milliseconds()
		atomic.AddInt64(&r.totalSetTime, duration)
		atomic.AddInt64(&r.setCount, 1)
	}()

	if !r.IsEnabled() {
		return nil
	}

	if len(items) == 0 {
		return fmt.Errorf("no items to cache")
	}

	// 序列化数据
	data, err := json.Marshal(items)
	if err != nil {
		atomic.AddInt64(&r.errors, 1)
		return fmt.Errorf("failed to marshal items: %w", err)
	}

	// 使用预编译语句
	now := time.Now().UnixMilli()
	_, err = r.stmtSet.ExecContext(ctx, id, string(data), now)

	if err != nil {
		atomic.AddInt64(&r.errors, 1)
		return fmt.Errorf("failed to set cache: %w", err)
	}

	atomic.AddInt64(&r.sets, 1)
	return nil
}

// Get 获取缓存
func (r *OptimizedCacheRepo) Get(id string) ([]model.NewsItem, int64, bool, error) {
	return r.GetWithContext(context.Background(), id)
}

// GetWithContext 带上下文的获取缓存
func (r *OptimizedCacheRepo) GetWithContext(ctx context.Context, id string) ([]model.NewsItem, int64, bool, error) {
	start := time.Now()
	defer func() {
		duration := time.Since(start).Milliseconds()
		atomic.AddInt64(&r.totalGetTime, duration)
		atomic.AddInt64(&r.getCount, 1)
	}()

	if !r.IsEnabled() {
		atomic.AddInt64(&r.misses, 1)
		return nil, 0, false, nil
	}

	var row struct {
		ID      string `json:"id"`
		Data    string `json:"data"`
		Updated int64  `json:"updated"`
	}

	err := r.stmtGet.QueryRowContext(ctx, id).Scan(&row.ID, &row.Data, &row.Updated)
	if err != nil {
		if err == sql.ErrNoRows {
			atomic.AddInt64(&r.misses, 1)
			return nil, 0, false, nil
		}
		atomic.AddInt64(&r.errors, 1)
		return nil, 0, false, fmt.Errorf("failed to get cache: %w", err)
	}

	if row.ID == "" {
		atomic.AddInt64(&r.misses, 1)
		return nil, 0, false, nil
	}

	// 反序列化数据
	var items []model.NewsItem
	if err := json.Unmarshal([]byte(row.Data), &items); err != nil {
		atomic.AddInt64(&r.errors, 1)
		return nil, 0, false, fmt.Errorf("failed to unmarshal cache data: %w", err)
	}

	atomic.AddInt64(&r.hits, 1)
	return items, row.Updated, true, nil
}

// GetBatch 批量获取缓存
func (r *OptimizedCacheRepo) GetBatch(ids []string) ([]struct {
	ID    string         `json:"id"`
	Items []model.NewsItem `json:"items"`
	Updated int64        `json:"updated"`
}, error) {
	return r.GetBatchWithContext(context.Background(), ids)
}

// GetBatchWithContext 带上下文的批量获取缓存
func (r *OptimizedCacheRepo) GetBatchWithContext(ctx context.Context, ids []string) ([]struct {
	ID    string         `json:"id"`
	Items []model.NewsItem `json:"items"`
	Updated int64        `json:"updated"`
}, error) {
	start := time.Now()
	defer func() {
		nlog.L().Info("batch cache operation completed",
			zap.Int("item_count", len(ids)),
			zap.Duration("duration", time.Since(start)))
	}()

	if !r.IsEnabled() || len(ids) == 0 {
		return []struct {
			ID    string         `json:"id"`
			Items []model.NewsItem `json:"items"`
			Updated int64        `json:"updated"`
		}{}, nil
	}

	// 构建IN查询
	placeholders := strings.Repeat("?,", len(ids)-1) + "?"
	query := fmt.Sprintf(`
		SELECT id, data, updated FROM caches
		WHERE id IN (%s)
		ORDER BY updated DESC
	`, placeholders)

	args := make([]interface{}, len(ids))
	for i, id := range ids {
		args[i] = id
	}

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		atomic.AddInt64(&r.errors, 1)
		return nil, fmt.Errorf("failed to query batch cache: %w", err)
	}
	defer rows.Close()

	var results []struct {
		ID    string         `json:"id"`
		Items []model.NewsItem `json:"items"`
		Updated int64        `json:"updated"`
	}

	for rows.Next() {
		var id, data string
		var updated int64

		if err := rows.Scan(&id, &data, &updated); err != nil {
			nlog.L().Warn("failed to scan cache row", zap.Error(err))
			continue
		}

		var items []model.NewsItem
		if err := json.Unmarshal([]byte(data), &items); err != nil {
			nlog.L().Warn("failed to unmarshal cache data", zap.String("id", id), zap.Error(err))
			continue
		}

		results = append(results, struct {
			ID    string         `json:"id"`
			Items []model.NewsItem `json:"items"`
			Updated int64        `json:"updated"`
		}{
			ID:      id,
			Items:   items,
			Updated: updated,
		})

		atomic.AddInt64(&r.hits, 1)
	}

	return results, nil
}

// Delete 删除缓存
func (r *OptimizedCacheRepo) Delete(id string) error {
	return r.DeleteWithContext(context.Background(), id)
}

// DeleteWithContext 带上下文的删除缓存
func (r *OptimizedCacheRepo) DeleteWithContext(ctx context.Context, id string) error {
	if !r.IsEnabled() {
		return nil
	}

	_, err := r.stmtDelete.ExecContext(ctx, id)
	if err != nil {
		atomic.AddInt64(&r.errors, 1)
		return fmt.Errorf("failed to delete cache: %w", err)
	}

	return nil
}

// Clear 清空所有缓存
func (r *OptimizedCacheRepo) Clear() error {
	return r.ClearWithContext(context.Background())
}

// ClearWithContext 带上下文的清空所有缓存
func (r *OptimizedCacheRepo) ClearWithContext(ctx context.Context) error {
	if !r.IsEnabled() {
		return nil
	}

	_, err := r.db.ExecContext(ctx, "DELETE FROM caches")
	if err != nil {
		atomic.AddInt64(&r.errors, 1)
		return fmt.Errorf("failed to clear cache: %w", err)
	}

	nlog.L().Info("all cache cleared")
	return nil
}

// GetStats 获取缓存统计信息
func (r *OptimizedCacheRepo) GetStats() map[string]interface{} {
	r.mu.RLock()
	defer r.mu.RUnlock()

	totalRequests := r.hits + r.misses
	hitRate := float64(0)
	if totalRequests > 0 {
		hitRate = float64(r.hits) / float64(totalRequests) * 100
	}

	avgSetTime := int64(0)
	if r.setCount > 0 {
		avgSetTime = r.totalSetTime / r.setCount
	}

	avgGetTime := int64(0)
	if r.getCount > 0 {
		avgGetTime = r.totalGetTime / r.getCount
	}

	return map[string]interface{}{
		"enabled":        r.enabled,
		"hits":           r.hits,
		"misses":         r.misses,
		"sets":           r.sets,
		"errors":         r.errors,
		"hit_rate":       fmt.Sprintf("%.2f%%", hitRate),
		"total_requests": totalRequests,
		"avg_set_time_ms": avgSetTime,
		"avg_get_time_ms": avgGetTime,
	}
}

// GetCacheCount 获取缓存数量
func (r *OptimizedCacheRepo) GetCacheCount() (int, error) {
	if !r.IsEnabled() || r.db == nil {
		return 0, nil
	}

	var count int
	err := r.db.QueryRow("SELECT COUNT(*) FROM caches").Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("failed to get cache count: %w", err)
	}

	return count, nil
}

// CleanupExpired 清理过期缓存
func (r *OptimizedCacheRepo) CleanupExpired(ttl time.Duration) error {
	return r.CleanupExpiredWithContext(context.Background(), ttl)
}

// CleanupExpiredWithContext 带上下文的清理过期缓存
func (r *OptimizedCacheRepo) CleanupExpiredWithContext(ctx context.Context, ttl time.Duration) error {
	if !r.IsEnabled() || r.db == nil {
		return nil
	}

	cutoff := time.Now().Add(-ttl).UnixMilli()
	result, err := r.db.ExecContext(ctx, "DELETE FROM caches WHERE updated < ?", cutoff)
	if err != nil {
		atomic.AddInt64(&r.errors, 1)
		return fmt.Errorf("failed to cleanup expired cache: %w", err)
	}

	if rowsAffected, _ := result.RowsAffected(); rowsAffected > 0 {
		nlog.L().Info("expired cache cleaned up", zap.Int64("rows_affected", rowsAffected))
	}

	return nil
}

// Close 关闭预编译语句
func (r *OptimizedCacheRepo) Close() error {
	r.mu.Lock()
	defer r.mu.Unlock()

	var errs []error

	if r.stmtSet != nil {
		if err := r.stmtSet.Close(); err != nil {
			errs = append(errs, fmt.Errorf("failed to close set statement: %w", err))
		}
	}

	if r.stmtGet != nil {
		if err := r.stmtGet.Close(); err != nil {
			errs = append(errs, fmt.Errorf("failed to close get statement: %w", err))
		}
	}

	if r.stmtDelete != nil {
		if err := r.stmtDelete.Close(); err != nil {
			errs = append(errs, fmt.Errorf("failed to close delete statement: %w", err))
		}
	}

	if len(errs) > 0 {
		return fmt.Errorf("multiple errors during close: %v", errs)
	}

	return nil
}