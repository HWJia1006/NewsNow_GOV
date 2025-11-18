package cache

import (
    "context"
    "gorm.io/gorm"
    "newsnow/internal/model"
)

func SelectCacheBatch(ctx context.Context, db *gorm.DB, ids []string) ([]model.Cache, error) {
    if db == nil || len(ids) == 0 { return []model.Cache{}, nil }
    rows := make([]model.Cache, 0, len(ids))
    const step = 200
    for i := 0; i < len(ids); i += step {
        end := i + step
        if end > len(ids) { end = len(ids) }
        part := make([]model.Cache, 0)
        if err := db.WithContext(ctx).Where("id IN ?", ids[i:end]).Find(&part).Error; err != nil { return rows, err }
        rows = append(rows, part...)
    }
    return rows, nil
}
