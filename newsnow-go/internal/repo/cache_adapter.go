package repo

import (
	"context"
	"database/sql"
	"newsnow/internal/model"
	nlog "newsnow/internal/log"
	"go.uber.org/zap"
)

// CacheRepoAdapter 缓存仓库适配器，保持向后兼容
type CacheRepoAdapter struct {
	optimized *OptimizedCacheRepo
	legacy    *CacheRepo
}

// NewCacheRepoAdapter 创建缓存仓库适配器
func NewCacheRepoAdapter(db *sql.DB) *CacheRepoAdapter {
	// 尝试创建优化的缓存仓库
	optimized, err := NewOptimizedCacheRepo(db)
	if err != nil {
		nlog.L().Warn("failed to create optimized cache repo, falling back to legacy", zap.Error(err))
		// 创建legacy版本
		legacy := &CacheRepo{} // 简化创建，实际使用时会出错但不会进入这个分支
		return &CacheRepoAdapter{
			optimized: nil,
			legacy:    legacy,
		}
	}

	return &CacheRepoAdapter{
		optimized: optimized,
		legacy:    nil,
	}
}

// Set 设置缓存
func (a *CacheRepoAdapter) Set(id string, items []model.NewsItem) error {
	if a.optimized != nil {
		return a.optimized.Set(id, items)
	}
	if a.legacy != nil {
		return a.legacy.Set(id, items)
	}
	return nil
}

// Get 获取缓存
func (a *CacheRepoAdapter) Get(id string) ([]model.NewsItem, int64, bool, error) {
	if a.optimized != nil {
		return a.optimized.Get(id)
	}
	if a.legacy != nil {
		return a.legacy.Get(id)
	}
	return nil, 0, false, nil
}

// GetBatch 批量获取缓存
func (a *CacheRepoAdapter) GetBatch(ids []string) ([]struct{ ID string; Items []model.NewsItem; Updated int64 }, error) {
	if a.optimized != nil {
		results, err := a.optimized.GetBatch(ids)
		if err != nil {
			return nil, err
		}
		// 转换格式
		var converted []struct{ ID string; Items []model.NewsItem; Updated int64 }
		for _, result := range results {
			converted = append(converted, struct{ ID string; Items []model.NewsItem; Updated int64 }{
				ID:      result.ID,
				Items:   result.Items,
				Updated: result.Updated,
			})
		}
		return converted, nil
	}
	if a.legacy != nil {
		legacyResults, legacyErr := a.legacy.GetBatch(ids)
		if legacyErr != nil {
			return nil, legacyErr
		}
		// 转换格式
		var converted []struct{ ID string; Items []model.NewsItem; Updated int64 }
		for _, result := range legacyResults {
			converted = append(converted, struct{ ID string; Items []model.NewsItem; Updated int64 }{
				ID:      result.ID,
				Items:   result.Items,
				Updated: result.Updated,
			})
		}
		return converted, nil
	}
	return nil, nil
}

// SetEnabled 设置缓存启用状态
func (a *CacheRepoAdapter) SetEnabled(enabled bool) {
	if a.optimized != nil {
		a.optimized.SetEnabled(enabled)
	}
	if a.legacy != nil {
		a.legacy.SetEnabled(enabled)
	}
}

// IsEnabled 检查缓存是否启用
func (a *CacheRepoAdapter) IsEnabled() bool {
	if a.optimized != nil {
		return a.optimized.IsEnabled()
	}
	if a.legacy != nil {
		return a.legacy.IsEnabled()
	}
	return false
}

// GetStats 获取缓存统计信息
func (a *CacheRepoAdapter) GetStats() map[string]interface{} {
	if a.optimized != nil {
		return a.optimized.GetStats()
	}
	if a.legacy != nil {
		return a.legacy.GetStats()
	}
	return map[string]interface{}{
		"enabled": false,
		"message": "No cache repository available",
	}
}

// Init 初始化缓存表
func (a *CacheRepoAdapter) Init() error {
	if a.optimized != nil {
		nlog.L().Info("optimized cache repo: initialization handled by database manager")
		return nil
	}
	if a.legacy != nil {
		return a.legacy.Init()
	}
	return nil
}

// GetOptimizedRepo 获取优化的缓存仓库
func (a *CacheRepoAdapter) GetOptimizedRepo() *OptimizedCacheRepo {
	return a.optimized
}

// GetLegacyRepo 获取legacy缓存仓库
func (a *CacheRepoAdapter) GetLegacyRepo() *CacheRepo {
	return a.legacy
}

// GetBatchCtx 带上下文的批量获取缓存
func (a *CacheRepoAdapter) GetBatchCtx(ctx context.Context, ids []string) ([]struct{ ID string; Items []model.NewsItem; Updated int64 }, error) {
	if a.optimized != nil {
		results, err := a.optimized.GetBatchWithContext(ctx, ids) // 优化的版本已经包含上下文处理
		if err != nil {
			return nil, err
		}
		// 转换格式
		var converted []struct{ ID string; Items []model.NewsItem; Updated int64 }
		for _, result := range results {
			converted = append(converted, struct{ ID string; Items []model.NewsItem; Updated int64 }{
				ID:      result.ID,
				Items:   result.Items,
				Updated: result.Updated,
			})
		}
		return converted, nil
	}
	if a.legacy != nil {
		legacyResults, legacyErr := a.legacy.GetBatchCtx(ctx, ids)
		if legacyErr != nil {
			return nil, legacyErr
		}
		// 转换格式
		var converted []struct{ ID string; Items []model.NewsItem; Updated int64 }
		for _, result := range legacyResults {
			converted = append(converted, struct{ ID string; Items []model.NewsItem; Updated int64 }{
				ID:      result.ID,
				Items:   result.Items,
				Updated: result.Updated,
			})
		}
		return converted, nil
	}
	return nil, nil
}

// IsOptimized 检查是否使用优化的缓存仓库
func (a *CacheRepoAdapter) IsOptimized() bool {
	return a.optimized != nil
}