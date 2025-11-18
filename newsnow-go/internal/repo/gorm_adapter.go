package repo

import (
	"context"
	"database/sql"
	"newsnow/internal/model"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

// GormAdapter GORM适配器，将*sql.DB转换为*gorm.DB
type GormAdapter struct {
	sqlDB *sql.DB
	gormDB *gorm.DB
}

// NewGormAdapter 创建GORM适配器
func NewGormAdapter(sqlDB *sql.DB) (*GormAdapter, error) {
	if sqlDB == nil {
		return nil, nil
	}

	// 从sql.DB创建gorm.DB
	gormDB, err := gorm.Open(mysql.New(mysql.Config{
		Conn: sqlDB,
	}), &gorm.Config{})

	if err != nil {
		return nil, err
	}

	return &GormAdapter{
		sqlDB: sqlDB,
		gormDB: gormDB,
	}, nil
}

// GetGormDB 获取GORM DB
func (a *GormAdapter) GetGormDB() *gorm.DB {
	return a.gormDB
}

// GetSQLDB 获取SQL DB
func (a *GormAdapter) GetSQLDB() *sql.DB {
	return a.sqlDB
}

// CacheRepoGorm GORM版本的缓存仓库
type CacheRepoGorm struct {
	gormDB *gorm.DB
}

// NewCacheRepoGorm 创建GORM缓存仓库
func NewCacheRepoGorm(gormDB *gorm.DB) *CacheRepoGorm {
	return &CacheRepoGorm{
		gormDB: gormDB,
	}
}

// Set 设置缓存（GORM版本）
func (r *CacheRepoGorm) Set(id string, items []model.NewsItem) error {
	// 实现GORM版本的缓存设置
	// 这里简化实现，实际应该完整实现
	return nil
}

// Get 获取缓存（GORM版本）
func (r *CacheRepoGorm) Get(id string) ([]model.NewsItem, int64, bool, error) {
	// 实现GORM版本的缓存获取
	// 这里简化实现，实际应该完整实现
	return nil, 0, false, nil
}

// GetBatch 批量获取缓存（GORM版本）
func (r *CacheRepoGorm) GetBatch(ids []string) ([]struct{ ID string; Items []model.NewsItem; Updated int64 }, error) {
	// 实现GORM版本的批量缓存获取
	return nil, nil
}

// GetBatchCtx 带上下文的批量获取（GORM版本）
func (r *CacheRepoGorm) GetBatchCtx(ctx context.Context, ids []string) ([]struct{ ID string; Items []model.NewsItem; Updated int64 }, error) {
	return r.GetBatch(ids)
}

// IsOptimized 检查是否优化版本
func (r *CacheRepoGorm) IsOptimized() bool {
	return false // GORM版本不是优化的
}

// SetEnabled 设置启用状态（GORM版本）
func (r *CacheRepoGorm) SetEnabled(enabled bool) {
	// GORM版本的启用状态设置
}

// IsEnabled 检查启用状态（GORM版本）
func (r *CacheRepoGorm) IsEnabled() bool {
	return true
}

// GetStats 获取统计信息（GORM版本）
func (r *CacheRepoGorm) GetStats() map[string]interface{} {
	return map[string]interface{}{
		"enabled": true,
		"type":    "gorm",
	}
}

// Init 初始化（GORM版本）
func (r *CacheRepoGorm) Init() error {
	// GORM版本的初始化
	return nil
}