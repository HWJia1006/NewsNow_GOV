package repo

import (
    "context"
    "encoding/json"
    "fmt"
    "strconv"
    "time"
    "gorm.io/gorm"
    "newsnow/internal/model"
)

type NewsItemRepo struct {
    db *gorm.DB
}

func NewNewsItemRepo(db *gorm.DB) *NewsItemRepo {
    return &NewsItemRepo{db: db}
}

// SaveItems 批量保存新闻项到news_item表
func (r *NewsItemRepo) SaveItems(sourceID string, items []model.NewsItem) error {
    if len(items) == 0 {
        return nil
    }

    now := time.Now().UnixMilli()
    dbItems := make([]model.NewsItemDB, 0, len(items))

    for _, item := range items {
        // 转换NewsItem到NewsItemDB
        dbItem := model.NewsItemDB{
            ID:        item.ID,
            SourceID:  sourceID,
            Title:     item.Title,
            URL:       item.URL,
            MobileURL: item.MobileURL,
            PubDate:   convertPubDateToInt64(item.PubDate),
            CreatedAt: now,
        }

        // 处理Extra字段
        if item.Extra != nil {
            extraBytes, err := json.Marshal(item.Extra)
            if err == nil {
                dbItem.Extra = extraBytes
            }
        }

        dbItems = append(dbItems, dbItem)
    }

    // 使用事务批量保存
    return r.db.Transaction(func(tx *gorm.DB) error {
        // 确保source表中存在该源记录
        var count int64
        tx.Raw("SELECT COUNT(*) FROM source WHERE id = ?", sourceID).Scan(&count)
        if count == 0 {
            // 插入source记录
            if err := tx.Exec("INSERT INTO source (id, name, interval_sec, created_at) VALUES (?, ?, ?, NOW())",
                sourceID, sourceID, 600).Error; err != nil {
                return fmt.Errorf("failed to create source record: %w", err)
            }
        }

        // 删除该源的旧数据（可选，根据需求）
        tx.Where("source_id = ?", sourceID).Delete(&model.NewsItemDB{})

        // 批量插入新数据
        if len(dbItems) > 0 {
            if err := tx.CreateInBatches(dbItems, 100).Error; err != nil {
                return err
            }
        }

        return nil
    })
}

// GetItemsBySource 根据源ID获取新闻项
func (r *NewsItemRepo) GetItemsBySource(sourceID string, limit int) ([]model.NewsItem, error) {
    var dbItems []model.NewsItemDB
    query := r.db.Where("source_id = ?", sourceID).Order("created_at DESC")
    if limit > 0 {
        query = query.Limit(limit)
    }

    if err := query.Find(&dbItems).Error; err != nil {
        return nil, err
    }

    // 转换为model.NewsItem
    items := make([]model.NewsItem, 0, len(dbItems))
    for _, dbItem := range dbItems {
        item := model.NewsItem{
            ID:        dbItem.ID,
            Title:     dbItem.Title,
            URL:       dbItem.URL,
            MobileURL: dbItem.MobileURL,
            PubDate:   dbItem.PubDate,
            Extra:     make(map[string]interface{}), // 初始化Extra字段
        }

        // 反序列化Extra字段
        if len(dbItem.Extra) > 0 {
            var extraData map[string]interface{}
            if err := json.Unmarshal(dbItem.Extra, &extraData); err == nil {
                item.Extra = extraData
            }
        }

        items = append(items, item)
    }

    return items, nil
}

// GetLatestItems 获取最新的新闻项
func (r *NewsItemRepo) GetLatestItems(limit int) ([]model.NewsItem, error) {
    var dbItems []model.NewsItemDB
    query := r.db.Order("created_at DESC")
    if limit > 0 {
        query = query.Limit(limit)
    }

    if err := query.Find(&dbItems).Error; err != nil {
        return nil, err
    }

    // 转换为model.NewsItem
    items := make([]model.NewsItem, 0, len(dbItems))
    for _, dbItem := range dbItems {
        item := model.NewsItem{
            ID:        dbItem.ID,
            Title:     dbItem.Title,
            URL:       dbItem.URL,
            MobileURL: dbItem.MobileURL,
            PubDate:   dbItem.PubDate,
            Extra:     make(map[string]interface{}), // 初始化Extra字段
        }

        // 反序列化Extra字段
        if len(dbItem.Extra) > 0 {
            var extraData map[string]interface{}
            if err := json.Unmarshal(dbItem.Extra, &extraData); err == nil {
                item.Extra = extraData
            }
        }

        items = append(items, item)
    }

    return items, nil
}

// GetItemsBySourceWithCtx 带上下文的获取方法
func (r *NewsItemRepo) GetItemsBySourceWithCtx(ctx context.Context, sourceID string, limit int) ([]model.NewsItem, error) {
    var dbItems []model.NewsItemDB
    query := r.db.WithContext(ctx).Where("source_id = ?", sourceID).Order("created_at DESC")
    if limit > 0 {
        query = query.Limit(limit)
    }

    if err := query.Find(&dbItems).Error; err != nil {
        return nil, err
    }

    // 转换为model.NewsItem
    items := make([]model.NewsItem, 0, len(dbItems))
    for _, dbItem := range dbItems {
        item := model.NewsItem{
            ID:        dbItem.ID,
            Title:     dbItem.Title,
            URL:       dbItem.URL,
            MobileURL: dbItem.MobileURL,
            PubDate:   dbItem.PubDate,
            Extra:     make(map[string]interface{}), // 初始化Extra字段
        }

        // 反序列化Extra字段
        if len(dbItem.Extra) > 0 {
            var extraData map[string]interface{}
            if err := json.Unmarshal(dbItem.Extra, &extraData); err == nil {
                item.Extra = extraData
            }
        }

        items = append(items, item)
    }

    return items, nil
}

// DeleteBySource 删除指定源的所有新闻项
func (r *NewsItemRepo) DeleteBySource(sourceID string) error {
    return r.db.Where("source_id = ?", sourceID).Delete(&model.NewsItemDB{}).Error
}

// CountBySource 统计指定源的新闻项数量
func (r *NewsItemRepo) CountBySource(sourceID string) (int64, error) {
    var count int64
    err := r.db.Model(&model.NewsItemDB{}).Where("source_id = ?", sourceID).Count(&count).Error
    return count, err
}

// convertPubDateToInt64 将interface{}类型的PubDate转换为int64
func convertPubDateToInt64(pubDate interface{}) int64 {
    if pubDate == nil {
        return 0
    }

    switch v := pubDate.(type) {
    case int64:
        return v
    case int:
        return int64(v)
    case float64:
        return int64(v)
    case string:
        if parsed, err := strconv.ParseInt(v, 10, 64); err == nil {
            return parsed
        }
        return 0
    default:
        return 0
    }
}