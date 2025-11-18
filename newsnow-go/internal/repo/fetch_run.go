package repo

import (
    "time"
    "gorm.io/gorm"
    "newsnow/internal/model"
)

type FetchRunRepo struct{ db *gorm.DB }

func NewFetchRunRepo(db *gorm.DB) *FetchRunRepo { return &FetchRunRepo{db: db} }

func (r *FetchRunRepo) Record(sourceID string, count int, status string, durationMS int) error {
    if r.db == nil { return nil }
    rec := &model.FetchRun{SourceID: sourceID, Count: count, Status: status, DurationMS: durationMS, CreatedAt: time.Now().UnixMilli()}
    return r.db.Create(rec).Error
}

func (r *FetchRunRepo) RecentBySource(sourceID string, limit int) ([]model.FetchRun, error) {
    if r.db == nil { return []model.FetchRun{}, nil }
    rows := make([]model.FetchRun, 0)
    err := r.db.Where("source_id = ?", sourceID).Order("created_at DESC").Limit(limit).Find(&rows).Error
    return rows, err
}

func (r *FetchRunRepo) RecentBySourceWithFilter(sourceID string, status string, from, to int64, limit int) ([]model.FetchRun, error) {
    if r.db == nil { return []model.FetchRun{}, nil }
    q := r.db.Where("source_id = ?", sourceID)
    if status != "" { q = q.Where("status = ?", status) }
    if from > 0 { q = q.Where("created_at >= ?", from) }
    if to > 0 { q = q.Where("created_at <= ?", to) }
    if limit <= 0 || limit > 200 { limit = 50 }
    rows := make([]model.FetchRun, 0)
    err := q.Order("created_at DESC").Limit(limit).Find(&rows).Error
    return rows, err
}

func (r *FetchRunRepo) RecentAll(status string, from, to int64, limit int) ([]model.FetchRun, error) {
    if r.db == nil { return []model.FetchRun{}, nil }
    q := r.db.Model(&model.FetchRun{})
    if status != "" { q = q.Where("status = ?", status) }
    if from > 0 { q = q.Where("created_at >= ?", from) }
    if to > 0 { q = q.Where("created_at <= ?", to) }
    if limit <= 0 || limit > 200 { limit = 50 }
    rows := make([]model.FetchRun, 0)
    err := q.Order("created_at DESC").Limit(limit).Find(&rows).Error
    return rows, err
}

type RunStats struct {
    SourceID      string
    Runs          int64
    Items         int64
    AvgDurationMS float64
    ErrorRuns     int64
    SuccessRuns   int64
    CacheRuns     int64
    LastTime      int64
}

func (r *FetchRunRepo) StatsBySource(status string, from, to int64, limit int) ([]RunStats, error) {
    if r.db == nil { return []RunStats{}, nil }
    if limit <= 0 || limit > 200 { limit = 50 }
    rows := make([]RunStats, 0)
    q := r.db.Model(&model.FetchRun{}).
        Select("source_id as source_id, COUNT(*) as runs, COALESCE(SUM(count),0) as items, COALESCE(AVG(duration_ms),0) as avg_duration_ms, SUM(CASE WHEN status='error' THEN 1 ELSE 0 END) as error_runs, SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as success_runs, SUM(CASE WHEN status='cache' THEN 1 ELSE 0 END) as cache_runs, MAX(created_at) as last_time")
    if status != "" { q = q.Where("status = ?", status) }
    if from > 0 { q = q.Where("created_at >= ?", from) }
    if to > 0 { q = q.Where("created_at <= ?", to) }
    err := q.Group("source_id").Order("last_time DESC").Limit(limit).Find(&rows).Error
    return rows, err
}

func (r *FetchRunRepo) StatsForSource(sourceID string, from, to int64) (RunStats, error) {
    if r.db == nil { return RunStats{}, nil }
    var row RunStats
    q := r.db.Model(&model.FetchRun{}).
        Select("source_id as source_id, COUNT(*) as runs, COALESCE(SUM(count),0) as items, COALESCE(AVG(duration_ms),0) as avg_duration_ms, SUM(CASE WHEN status='error' THEN 1 ELSE 0 END) as error_runs, SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as success_runs, SUM(CASE WHEN status='cache' THEN 1 ELSE 0 END) as cache_runs, MAX(created_at) as last_time").
        Where("source_id = ?", sourceID)
    if from > 0 { q = q.Where("created_at >= ?", from) }
    if to > 0 { q = q.Where("created_at <= ?", to) }
    err := q.Group("source_id").Take(&row).Error
    return row, err
}

type RunBucket struct {
    BucketTS      int64  `gorm:"column:bucket_ts"`
    SourceID      string `gorm:"column:source_id"`
    Runs          int64
    Items         int64
    AvgDurationMS float64
    ErrorRuns     int64
    SuccessRuns   int64
    CacheRuns     int64
}

func bucketMillis(bucket string) int64 {
    switch bucket {
    case "minute":
        return 60000
    case "day":
        return 86400000
    default:
        return 3600000
    }
}

func (r *FetchRunRepo) StatsBuckets(status string, from, to int64, bucket string, limit int) ([]RunBucket, error) {
    if r.db == nil { return []RunBucket{}, nil }
    if limit <= 0 || limit > 500 { limit = 100 }
    bm := bucketMillis(bucket)
    rows := make([]RunBucket, 0)
    q := r.db.Model(&model.FetchRun{}).
        Select("created_at - MOD(created_at, ?) as bucket_ts, '' as source_id, COUNT(*) as runs, COALESCE(SUM(count),0) as items, COALESCE(AVG(duration_ms),0) as avg_duration_ms, SUM(CASE WHEN status='error' THEN 1 ELSE 0 END) as error_runs, SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as success_runs, SUM(CASE WHEN status='cache' THEN 1 ELSE 0 END) as cache_runs", bm)
    if status != "" { q = q.Where("status = ?", status) }
    if from > 0 { q = q.Where("created_at >= ?", from) }
    if to > 0 { q = q.Where("created_at <= ?", to) }
    err := q.Group("bucket_ts").Order("bucket_ts DESC").Limit(limit).Find(&rows).Error
    return rows, err
}

func (r *FetchRunRepo) StatsBucketsForSource(sourceID string, status string, from, to int64, bucket string, limit int) ([]RunBucket, error) {
    if r.db == nil { return []RunBucket{}, nil }
    if limit <= 0 || limit > 500 { limit = 100 }
    bm := bucketMillis(bucket)
    rows := make([]RunBucket, 0)
    q := r.db.Model(&model.FetchRun{}).
        Select("created_at - MOD(created_at, ?) as bucket_ts, source_id as source_id, COUNT(*) as runs, COALESCE(SUM(count),0) as items, COALESCE(AVG(duration_ms),0) as avg_duration_ms, SUM(CASE WHEN status='error' THEN 1 ELSE 0 END) as error_runs, SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as success_runs, SUM(CASE WHEN status='cache' THEN 1 ELSE 0 END) as cache_runs", bm).
        Where("source_id = ?", sourceID)
    if status != "" { q = q.Where("status = ?", status) }
    if from > 0 { q = q.Where("created_at >= ?", from) }
    if to > 0 { q = q.Where("created_at <= ?", to) }
    err := q.Group("bucket_ts, source_id").Order("bucket_ts DESC").Limit(limit).Find(&rows).Error
    return rows, err
}
