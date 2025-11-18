package repo

import (
	"context"
	"newsnow/internal/model"
)

// CacheRepository 缓存仓库接口
type CacheRepository interface {
	Set(id string, items []model.NewsItem) error
	Get(id string) ([]model.NewsItem, int64, bool, error)
	GetBatch(ids []string) ([]struct{ ID string; Items []model.NewsItem; Updated int64 }, error)
	GetBatchCtx(ctx context.Context, ids []string) ([]struct{ ID string; Items []model.NewsItem; Updated int64 }, error)
	SetEnabled(enabled bool)
	IsEnabled() bool
	GetStats() map[string]interface{}
	Init() error
	IsOptimized() bool // 添加这个方法
}

// 确保CacheRepoAdapter实现了CacheRepository接口
var _ CacheRepository = (*CacheRepoAdapter)(nil)
var _ CacheRepository = (*CacheRepoGorm)(nil)

// 确保CacheRepoAdapter实现了CacheRepository接口
var _ CacheRepository = (*CacheRepoAdapter)(nil)