package handler

import (
    "net/http"
    "strconv"
    "time"
    "github.com/gin-gonic/gin"
    nlog "newsnow/internal/log"
    "newsnow/internal/repo"
    "go.uber.org/zap"
)

func SourceRun(runRepo *repo.FetchRunRepo) gin.HandlerFunc {
    return func(c *gin.Context) {
        id := c.Query("id")
        if id == "" { c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "missing id"}); return }
        limStr := c.Query("limit")
        lim := 50
        if limStr != "" { if v, err := strconv.Atoi(limStr); err == nil && v > 0 && v <= 200 { lim = v } }
        status := c.Query("status")
        fromStr := c.Query("from")
        toStr := c.Query("to")
        var from, to int64
        if fromStr != "" { if v, err := strconv.ParseInt(fromStr, 10, 64); err == nil { from = v } }
        if toStr == "now" { to = time.Now().UnixMilli() } else if toStr != "" { if v, err := strconv.ParseInt(toStr, 10, 64); err == nil { to = v } }
        rows, err := runRepo.RecentBySourceWithFilter(id, status, from, to, lim)
        if err != nil { c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "db error"}); return }
        c.JSON(http.StatusOK, rows)
    }
}

func SourceRunAll(runRepo *repo.FetchRunRepo) gin.HandlerFunc {
    return func(c *gin.Context) {
        limStr := c.Query("limit")
        lim := 50
        if limStr != "" { if v, err := strconv.Atoi(limStr); err == nil && v > 0 && v <= 200 { lim = v } }
        status := c.Query("status")
        fromStr := c.Query("from")
        toStr := c.Query("to")
        var from, to int64
        if fromStr != "" { if v, err := strconv.ParseInt(fromStr, 10, 64); err == nil { from = v } }
        if toStr == "now" { to = time.Now().UnixMilli() } else if toStr != "" { if v, err := strconv.ParseInt(toStr, 10, 64); err == nil { to = v } }
        rows, err := runRepo.RecentAll(status, from, to, lim)
        if err != nil { c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "db error"}); return }
        c.JSON(http.StatusOK, rows)
    }
}

func SourceRunStats(runRepo *repo.FetchRunRepo) gin.HandlerFunc {
    return func(c *gin.Context) {
        limStr := c.Query("limit")
        lim := 50
        if limStr != "" { if v, err := strconv.Atoi(limStr); err == nil && v > 0 && v <= 200 { lim = v } }
        status := c.Query("status")
        fromStr := c.Query("from")
        toStr := c.Query("to")
        cursorStr := c.Query("cursor")
        var from, to int64
        if fromStr != "" { if v, err := strconv.ParseInt(fromStr, 10, 64); err == nil { from = v } }
        if toStr == "now" { to = time.Now().UnixMilli() } else if toStr != "" { if v, err := strconv.ParseInt(toStr, 10, 64); err == nil { to = v } }
        if cursorStr == "now" { to = time.Now().UnixMilli()-1 } else if cursorStr != "" { if v, err := strconv.ParseInt(cursorStr, 10, 64); err == nil { to = v-1 } }
        rows, err := runRepo.StatsBySource(status, from, to, lim)
        if err != nil { c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "db error"}); return }
        var nextCursor int64
        if len(rows) > 0 { nextCursor = rows[len(rows)-1].LastTime }
        if nextCursor > 0 { c.Header("X-Next-Cursor", strconv.FormatInt(nextCursor, 10)) }
        nlog.L().Info("stats.by_source", zap.Int("count", len(rows)), zap.Int("limit", lim), zap.Int64("next_cursor", nextCursor))
        c.JSON(http.StatusOK, rows)
    }
}

func SourceRunStatsForSource(runRepo *repo.FetchRunRepo) gin.HandlerFunc {
    return func(c *gin.Context) {
        id := c.Query("id")
        if id == "" { c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "missing id"}); return }
        fromStr := c.Query("from")
        toStr := c.Query("to")
        var from, to int64
        if fromStr != "" { if v, err := strconv.ParseInt(fromStr, 10, 64); err == nil { from = v } }
        if toStr == "now" { to = time.Now().UnixMilli() } else if toStr != "" { if v, err := strconv.ParseInt(toStr, 10, 64); err == nil { to = v } }
        row, err := runRepo.StatsForSource(id, from, to)
        if err != nil { c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "db error"}); return }
        c.JSON(http.StatusOK, row)
    }
}

func SourceRunStatsBuckets(runRepo *repo.FetchRunRepo) gin.HandlerFunc {
    return func(c *gin.Context) {
        bucket := c.Query("bucket")
        if bucket == "" { bucket = "hour" }
        limStr := c.Query("limit")
        lim := 100
        if limStr != "" { if v, err := strconv.Atoi(limStr); err == nil && v > 0 && v <= 500 { lim = v } }
        status := c.Query("status")
        fromStr := c.Query("from")
        toStr := c.Query("to")
        cursorStr := c.Query("cursor")
        var from, to int64
        if fromStr != "" { if v, err := strconv.ParseInt(fromStr, 10, 64); err == nil { from = v } }
        if toStr == "now" { to = time.Now().UnixMilli() } else if toStr != "" { if v, err := strconv.ParseInt(toStr, 10, 64); err == nil { to = v } }
        if cursorStr == "now" { to = time.Now().UnixMilli()-1 } else if cursorStr != "" { if v, err := strconv.ParseInt(cursorStr, 10, 64); err == nil { to = v-1 } }
        rows, err := runRepo.StatsBuckets(status, from, to, bucket, lim)
        if err != nil { c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "db error"}); return }
        var nextCursor int64
        if len(rows) > 0 { nextCursor = rows[len(rows)-1].BucketTS }
        if nextCursor > 0 { c.Header("X-Next-Cursor", strconv.FormatInt(nextCursor, 10)) }
        nlog.L().Info("stats.buckets", zap.Int("count", len(rows)), zap.Int("limit", lim), zap.String("bucket", bucket), zap.Int64("next_cursor", nextCursor))
        c.JSON(http.StatusOK, rows)
    }
}

func SourceRunStatsBucketsForSource(runRepo *repo.FetchRunRepo) gin.HandlerFunc {
    return func(c *gin.Context) {
        id := c.Query("id")
        if id == "" { c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "missing id"}); return }
        bucket := c.Query("bucket")
        if bucket == "" { bucket = "hour" }
        limStr := c.Query("limit")
        lim := 100
        if limStr != "" { if v, err := strconv.Atoi(limStr); err == nil && v > 0 && v <= 500 { lim = v } }
        status := c.Query("status")
        fromStr := c.Query("from")
        toStr := c.Query("to")
        cursorStr := c.Query("cursor")
        var from, to int64
        if fromStr != "" { if v, err := strconv.ParseInt(fromStr, 10, 64); err == nil { from = v } }
        if toStr == "now" { to = time.Now().UnixMilli() } else if toStr != "" { if v, err := strconv.ParseInt(toStr, 10, 64); err == nil { to = v } }
        if cursorStr == "now" { to = time.Now().UnixMilli()-1 } else if cursorStr != "" { if v, err := strconv.ParseInt(cursorStr, 10, 64); err == nil { to = v-1 } }
        rows, err := runRepo.StatsBucketsForSource(id, status, from, to, bucket, lim)
        if err != nil { c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "db error"}); return }
        var nextCursor int64
        if len(rows) > 0 { nextCursor = rows[len(rows)-1].BucketTS }
        if nextCursor > 0 { c.Header("X-Next-Cursor", strconv.FormatInt(nextCursor, 10)) }
        nlog.L().Info("stats.buckets.source", zap.String("id", id), zap.Int("count", len(rows)), zap.Int("limit", lim), zap.String("bucket", bucket), zap.Int64("next_cursor", nextCursor))
        c.JSON(http.StatusOK, rows)
    }
}
