package repo

import (
    "context"
    "errors"
    "fmt"
    "strings"
    "sync"
    "sync/atomic"
    "time"
    "gorm.io/gorm"
    "newsnow/internal/model"
)

// CacheInfo 缓存信息结构（参考 TypeScript 的 CacheInfo）
type CacheInfo struct {
    ID      string         `json:"id"`
    Updated int64          `json:"updated"`
    Items   []model.NewsItem `json:"items"`
}

// CacheRow 数据库缓存行结构（参考 TypeScript 的 CacheRow）
type CacheRow struct {
    ID      string `db:"id"`
    Data    string `db:"data"`
    Updated int64  `db:"updated"`
}

// Cache 数据库缓存管理类（参考 TypeScript 的 Cache 类）
type CacheRepo struct {
    db          *gorm.DB
    mu          sync.RWMutex
    newsItemRepo *NewsItemRepo
    enabled     bool // 是否启用缓存

    // 配置
    defaultTTL int64 // 默认TTL，毫秒

    // 统计
    hits   int64
    misses int64
}

// NewCacheRepo 创建缓存仓库实例
func NewCacheRepo(db *gorm.DB) *CacheRepo {
    newsItemRepo := NewNewsItemRepo(db)
    return &CacheRepo{
        db:           db,
        newsItemRepo: newsItemRepo,
        enabled:      true, // 默认启用缓存
        defaultTTL:   30 * 60 * 1000, // 默认30分钟TTL
    }
}

// SetEnabled 设置缓存启用状态
func (c *CacheRepo) SetEnabled(enabled bool) {
    c.mu.Lock()
    defer c.mu.Unlock()
    c.enabled = enabled
}

// IsEnabled 检查缓存是否启用
func (c *CacheRepo) IsEnabled() bool {
    c.mu.RLock()
    defer c.mu.RUnlock()
    return c.enabled
}

// Init 初始化缓存表（参考 TypeScript 的 init 方法）
func (c *CacheRepo) Init() error {
    if c.db == nil {
        return fmt.Errorf("database connection is nil")
    }

    // 创建缓存表 (注意：使用复数形式 'caches' 匹配实际数据库表名)
    err := c.db.Exec(`
        CREATE TABLE IF NOT EXISTS caches (
            id VARCHAR(128) PRIMARY KEY,
            updated BIGINT NOT NULL,
            data LONGTEXT NOT NULL
        );
    `).Error

    if err != nil {
        return fmt.Errorf("failed to create cache table: %v", err)
    }

    fmt.Println("Cache table initialized successfully")
    return nil
}

// Set 设置缓存（参考 TypeScript 的 set 方法）
func (c *CacheRepo) Set(id string, items []model.NewsItem) error {
    // 如果缓存被禁用，直接返回
    if !c.IsEnabled() {
        return nil
    }

    if c.db == nil {
        return fmt.Errorf("database connection is nil")
    }

    now := time.Now().UnixMilli()

    // 序列化数据
    data, err := model.MarshalNews(items)
    if err != nil {
        return fmt.Errorf("failed to marshal items: %v", err)
    }

    // 保存到数据库（使用 INSERT OR REPLACE，完全参考TypeScript代码）
    // 注意：这里的 updated 字段记录的是缓存设置时间，即爬虫完成时间
    err = c.db.Exec(`
        INSERT INTO caches (id, data, updated) VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE data = VALUES(data), updated = VALUES(updated)
    `, id, string(data), now).Error

    if err != nil {
        return fmt.Errorf("failed to save cache to database: %v", err)
    }

    fmt.Printf("set %s cache (%d items) at timestamp %d\n", id, len(items), now)

    // 同时保存到news_item表（保持原有功能）
    if c.newsItemRepo != nil {
        if err := c.newsItemRepo.SaveItems(id, items); err != nil {
            fmt.Printf("Warning: Failed to save items to news_item table for source %s: %v\n", id, err)
        }
    }

    return nil
}

// Get 获取缓存（参考 TypeScript 的 get 方法）
func (c *CacheRepo) Get(id string) (items []model.NewsItem, updated int64, ok bool, err error) {
    // 如果缓存被禁用，直接返回未命中
    if !c.IsEnabled() {
        atomic.AddInt64(&c.misses, 1)
        return nil, 0, false, nil
    }

    if c.db == nil {
        atomic.AddInt64(&c.misses, 1)
        return nil, 0, false, nil
    }

    // 直接查询数据库（完全参考TypeScript代码）
    var row CacheRow
    err = c.db.Raw("SELECT id, data, updated FROM caches WHERE id = ?", id).Scan(&row).Error
    if err != nil {
        if errors.Is(err, gorm.ErrRecordNotFound) {
            atomic.AddInt64(&c.misses, 1)
            return nil, 0, false, nil
        }
        return nil, 0, false, err
    }

    // 如果没有找到记录
    if row.ID == "" {
        atomic.AddInt64(&c.misses, 1)
        return nil, 0, false, nil
    }

    // 反序列化数据
    items, err = model.UnmarshalNews([]byte(row.Data))
    if err != nil {
        return nil, 0, false, fmt.Errorf("failed to unmarshal cache data: %v", err)
    }

    fmt.Printf("get %s cache (%d items)\n", id, len(items))
    atomic.AddInt64(&c.hits, 1)
    return items, row.Updated, true, nil
}

// GetEntire 批量获取缓存（参考 TypeScript 的 getEntire 方法）
func (c *CacheRepo) GetEntire(ids []string) ([]CacheInfo, error) {
    var result []CacheInfo

    // 如果缓存被禁用，直接返回空结果
    if !c.IsEnabled() || c.db == nil {
        return result, nil
    }

    if len(ids) == 0 {
        return result, nil
    }

    // 构建IN查询（参考TypeScript代码的实现方式）
    placeholders := make([]string, len(ids))
    args := make([]interface{}, len(ids))
    for i, id := range ids {
        placeholders[i] = "?"
        args[i] = id
    }

    query := fmt.Sprintf("SELECT id, data, updated FROM caches WHERE id IN (%s)",
        strings.Join(placeholders, ","))

    var rows []CacheRow
    err := c.db.Raw(query, args...).Scan(&rows).Error
    if err != nil {
        return result, fmt.Errorf("failed to fetch batch cache from database: %v", err)
    }

    // 处理数据库结果
    for _, row := range rows {
        items, err := model.UnmarshalNews([]byte(row.Data))
        if err != nil {
            fmt.Printf("Warning: Failed to unmarshal cache for source %s: %v\n", row.ID, err)
            continue
        }

        cacheInfo := CacheInfo{
            ID:      row.ID,
            Updated: row.Updated,
            Items:   items,
        }

        result = append(result, cacheInfo)
    }

    return result, nil
}

// GetBatch 批量获取缓存（保持向后兼容）
func (c *CacheRepo) GetBatch(ids []string) (res []struct{ ID string; Items []model.NewsItem; Updated int64 }, err error) {
    cacheInfos, err := c.GetEntire(ids)
    if err != nil {
        return res, err
    }

    for _, cacheInfo := range cacheInfos {
        res = append(res, struct{ ID string; Items []model.NewsItem; Updated int64 }{
            ID:      cacheInfo.ID,
            Items:   cacheInfo.Items,
            Updated: cacheInfo.Updated,
        })
    }

    return res, nil
}

// GetBatchCtx 带上下文的批量获取缓存
func (c *CacheRepo) GetBatchCtx(ctx context.Context, ids []string) (res []struct{ ID string; Items []model.NewsItem; Updated int64 }, err error) {
    cacheInfos, err := c.GetEntire(ids)
    if err != nil {
        return res, err
    }

    for _, cacheInfo := range cacheInfos {
        res = append(res, struct{ ID string; Items []model.NewsItem; Updated int64 }{
            ID:      cacheInfo.ID,
            Items:   cacheInfo.Items,
            Updated: cacheInfo.Updated,
        })
    }

    return res, nil
}

// GetStats 获取缓存统计信息
func (c *CacheRepo) GetStats() map[string]interface{} {
    totalRequests := c.hits + c.misses
    hitRate := float64(0)
    if totalRequests > 0 {
        hitRate = float64(c.hits) / float64(totalRequests) * 100
    }

    return map[string]interface{}{
        "enabled":           c.IsEnabled(),
        "hits":              c.hits,
        "misses":            c.misses,
        "hit_rate":          fmt.Sprintf("%.2f%%", hitRate),
        "total_requests":    totalRequests,
        "default_ttl_min":   c.defaultTTL / (1000 * 60),
    }
}

// IsExpired 检查缓存是否过期
func (c *CacheRepo) IsExpired(updated int64, now int64) bool {
    return (now - updated) > c.defaultTTL
}
