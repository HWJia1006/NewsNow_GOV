package handler

import (
    "encoding/base64"
    "fmt"
    "io"
    "net/http"
    "strings"
    "sync"
    "time"
    "github.com/gin-gonic/gin"
    nlog "newsnow/internal/log"
    "newsnow/internal/model"
    "newsnow/internal/service"
    "go.uber.org/zap"
)

func SourceGet(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        // 添加调试日志
        fmt.Printf("DEBUG: Request received for source: %s\n", c.Query("id"))

        // 支持多种参数名以兼容前端
        sourceId := c.Query("id")
        if sourceId == "" {
            sourceId = c.Query("i") // 别名参数
        }

        if sourceId == "" {
            fmt.Printf("DEBUG: Missing source parameter\n")
            c.JSON(http.StatusBadRequest, gin.H{
                "code":    400,
                "message": "missing required parameter: id or i",
                "data":    nil,
            })
            return
        }

        fmt.Printf("DEBUG: Processing source: %s\n", sourceId)

        // 使用service层的映射功能

        // 解析请求选项
        latestParam := c.Query("latest")
        options := map[string]interface{}{
            "forceRefresh": latestParam == "true", // 只有 latest=true 时才强制刷新
            "useCache":      c.Query("cache") != "false",
            "limit":         c.Query("limit"),
            "category":     c.Query("category"),
            "search":        c.Query("search"),
        }

        // 处理搜索功能
        if searchQuery := c.Query("search"); searchQuery != "" {
            result, err := svc.SearchSources(sourceId, searchQuery, options)
            handleSourceResponse(c, result, err, sourceId, sourceId)
            return
        }

        // 处理热点获取
        if c.Query("hot") != "" {
            result, err := svc.GetHottest(sourceId, options)
            handleSourceResponse(c, result, err, sourceId, sourceId)
            return
        }

        // 处理实时新闻获取
        if c.Query("realtime") != "" {
            result, err := svc.GetRealtime(sourceId, options)
            handleSourceResponse(c, result, err, sourceId, sourceId)
            return
        }

        // 标准数据源获取
        result, err := svc.GetSourceEnhanced(sourceId, options)
        handleSourceResponse(c, result, err, sourceId, sourceId)
    }
}

// handleSourceResponse 统一处理响应
func handleSourceResponse(c *gin.Context, result interface{}, err error, requestedId, sourceId string) {
    if err != nil {
        if err.Error() == "source not found" {
            c.JSON(http.StatusNotFound, gin.H{
                "code":    404,
                "message": "source not found",
                "data": map[string]interface{}{
                    "status":   "error",
                    "id":       requestedId,
                    "mapped_to": sourceId,
                    "updatedTime": time.Now().UnixMilli(),
                    "items":    []interface{}{},
                },
            })
            return
        }
        c.JSON(http.StatusBadGateway, gin.H{
            "code":    502,
            "message": "upstream error: " + err.Error(),
            "data": map[string]interface{}{
                "status":   "error",
                "id":       requestedId,
                "mapped_to": sourceId,
                "updatedTime": time.Now().UnixMilli(),
                "items":    []interface{}{},
            },
        })
        return
    }

    c.JSON(http.StatusOK, result)
}

type batchReq struct{ Sources []string `json:"sources"` }

func SourceBatch(svc *service.SourceService, repo interface{ GetBatch([]string) ([]struct{ ID string; Items []model.NewsItem; Updated int64 }, error) }) gin.HandlerFunc {
    return func(c *gin.Context) {
        var r batchReq
        if err := c.BindJSON(&r); err != nil || len(r.Sources) == 0 {
            c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid body"})
            return
        }
        rows, err := repo.GetBatch(r.Sources)
        if err != nil {
            c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "db error"})
            return
        }
        now := time.Now().UnixMilli()
        out := make([]model.SourceResponse, 0, len(rows))
        for _, row := range rows {
            ts := row.Updated
            if now-row.Updated < svc.IntervalMillis() {
                ts = now
            }
            out = append(out, model.SourceResponse{Status: "cache", ID: row.ID, UpdatedTime: ts, Items: row.Items})
        }
        c.JSON(http.StatusOK, out)
    }
}

func ProxyImage() gin.HandlerFunc {
    return func(c *gin.Context) {
        img := c.Query("url")
        typ := c.Query("type")
        if img == "" {
            c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "missing url"})
            return
        }
        u := img
        if typ == "base64" {
            b, err := base64.StdEncoding.DecodeString(img)
            if err != nil {
                b, err = base64.URLEncoding.DecodeString(img)
            }
            if err == nil {
                u = string(b)
            }
        }
        req, _ := http.NewRequest("GET", u, nil)
        req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36")
        hc := &http.Client{Timeout: 10 * time.Second}
        resp, err := hc.Do(req)
        if err != nil {
            nlog.L().Error("proxy.image.error", zap.String("url", u), zap.Error(err))
            c.JSON(http.StatusBadGateway, gin.H{"code": 502, "message": "upstream error"})
            return
        }
        defer resp.Body.Close()
        body, _ := io.ReadAll(resp.Body)
        c.Header("Access-Control-Allow-Origin", "*")
        c.Header("Access-Control-Allow-Credentials", "*")
        c.Header("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, OPTIONS")
        c.Header("Access-Control-Allow-Headers", "*")
        ct := resp.Header.Get("Content-Type")
        if ct == "" {
            ct = "application/octet-stream"
        }
        c.Data(resp.StatusCode, ct, body)
        nlog.L().Info("proxy.image", zap.String("url", u), zap.Int("status", resp.StatusCode), zap.Int("size", len(body)))
    }
}

// CacheStats 获取缓存统计信息
func CacheStats(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        stats := svc.GetCacheStats()
        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "success",
            "data": stats,
        })
    }
}

// ClearCache 清空缓存
func ClearCache(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        // 清空前端缓存
        svc.ClearFrontendCache()

        nlog.L().Info("frontend cache cleared")
        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "frontend cache cleared successfully",
        })
    }
}

// GetSourceConfigs 获取数据源配置
func GetSourceConfigs(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        configs := svc.GetAllSourceConfigs()
        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "success",
            "data": configs,
        })
    }
}

// GetSourceConfig 获取单个数据源配置
func GetSourceConfig(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
            c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "missing source id"})
            return
        }

        config, exists := svc.GetSourceConfig(id)
        if !exists {
            c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "source config not found"})
            return
        }

        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "success",
            "data": config,
        })
    }
}

// UpdateSourceConfig 更新数据源配置
func UpdateSourceConfig(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        var config model.SourceConfig
        if err := c.ShouldBindJSON(&config); err != nil {
            c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid config data"})
            return
        }

        // 更新配置
        svc.UpdateSourceConfig(config)

        // 保存到文件
        if err := svc.SaveSourceConfigs(); err != nil {
            nlog.L().Error("failed to save source configs", zap.Error(err))
            c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "failed to save config"})
            return
        }

        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "source config updated successfully",
            "data": config,
        })
    }
}

// EnhancedSourceGet 获取增强的数据源信息（包含时间信息）
func EnhancedSourceGet(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        id := c.Query("id")
        if id == "" {
            c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "missing id"})
            return
        }

        latest := c.Query("latest") == "true"

        enhanced, err := svc.GetEnhancedSource(id, latest)
        if err != nil {
            if err.Error() == "source not found" {
                c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "source not found"})
                return
            }
            c.JSON(http.StatusBadGateway, gin.H{"code": 502, "message": "upstream error"})
            return
        }

        c.JSON(http.StatusOK, enhanced)
    }
}

// EnhancedEntireBatch 批量获取增强的数据源信息
func EnhancedEntireBatch(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        var r struct {
            Sources []string `json:"sources"`
            Latest  bool     `json:"latest"`
        }

        if err := c.BindJSON(&r); err != nil || len(r.Sources) == 0 {
            c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid body"})
            return
        }

        results, err := svc.GetEnhancedEntire(r.Sources, r.Latest)
        if err != nil {
            c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "batch request failed"})
            return
        }

        c.JSON(http.StatusOK, results)
    }
}

// CacheTimestamps 获取缓存时间戳信息
func CacheTimestamps(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        sourcesParam := c.Query("sources")
        if sourcesParam == "" {
            c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "missing sources parameter"})
            return
        }

        // 解析sources参数（逗号分隔）
        sources := strings.Split(sourcesParam, ",")
        for i, source := range sources {
            sources[i] = strings.TrimSpace(source)
        }

        infos := svc.GetCacheTimestampInfos(sources)
        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "success",
            "data": infos,
        })
    }
}

// RefreshScheduler 刷新调度器状态管理
type RefreshScheduler struct {
    IsRunning bool      `json:"is_running"`
    LastRun   time.Time `json:"last_run"`
    NextRun   time.Time `json:"next_run"`
    Interval  string    `json:"interval"`
    ActiveCount int    `json:"active_count"`
    mu        sync.RWMutex
}

var globalScheduler = &RefreshScheduler{
    IsRunning: false,
    Interval:  "20m",
}

// RefreshStatus 获取刷新调度状态
func RefreshStatus() gin.HandlerFunc {
    return func(c *gin.Context) {
        globalScheduler.mu.RLock()
        defer globalScheduler.mu.RUnlock()

        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "success",
            "data": globalScheduler,
        })
    }
}

// RefreshStart 启动刷新调度
func RefreshStart(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        var req struct {
            Interval string `json:"interval,omitempty"`
            Sources  []string `json:"sources,omitempty"`
        }

        if err := c.BindJSON(&req); err != nil {
            c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid request body"})
            return
        }

        globalScheduler.mu.Lock()
        defer globalScheduler.mu.Unlock()

        if globalScheduler.IsRunning {
            c.JSON(http.StatusConflict, gin.H{"code": 409, "message": "scheduler is already running"})
            return
        }

        // 设置默认间隔
        if req.Interval == "" {
            req.Interval = "20m"
        }
        globalScheduler.Interval = req.Interval
        globalScheduler.IsRunning = true

        // 启动后台刷新任务
        go runBackgroundRefresh(svc, req.Sources, req.Interval)

        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "scheduler started successfully",
            "data": map[string]interface{}{
                "interval": req.Interval,
                "sources_count": len(req.Sources),
                "is_running": true,
            },
        })
    }
}

// RefreshStop 停止刷新调度
func RefreshStop() gin.HandlerFunc {
    return func(c *gin.Context) {
        globalScheduler.mu.Lock()
        defer globalScheduler.mu.Unlock()

        if !globalScheduler.IsRunning {
            c.JSON(http.StatusConflict, gin.H{"code": 409, "message": "scheduler is not running"})
            return
        }

        globalScheduler.IsRunning = false

        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "scheduler stopped successfully",
        })
    }
}

// RefreshNow 立即执行一次刷新
func RefreshNow(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        var req struct {
            Sources []string `json:"sources,omitempty"`
            Force   bool     `json:"force,omitempty"`
        }

        if err := c.BindJSON(&req); err != nil {
            // 如果没有请求体，则刷新所有活跃数据源
            req.Sources = []string{}
            req.Force = true
        }

        // 如果没有指定sources，则获取所有活跃数据源
        if len(req.Sources) == 0 {
            activeSources := svc.GetActiveSources()
            for _, config := range activeSources {
                req.Sources = append(req.Sources, config.ID)
            }
        }

        startTime := time.Now()
        results := make([]map[string]interface{}, 0)

        // 并发刷新指定数据源
        var wg sync.WaitGroup
        var mu sync.Mutex
        semaphore := make(chan struct{}, 5) // 限制并发数为5

        for _, sourceID := range req.Sources {
            wg.Add(1)
            go func(id string) {
                defer wg.Done()
                semaphore <- struct{}{}
                defer func() { <-semaphore }()

                result := map[string]interface{}{
                    "source_id": id,
                    "timestamp": time.Now().UnixMilli(),
                }

                _, err := svc.GetSource(id, req.Force)
                if err != nil {
                    result["status"] = "error"
                    result["error"] = err.Error()
                } else {
                    result["status"] = "success"
                }
                result["duration"] = time.Since(startTime).Milliseconds()

                mu.Lock()
                results = append(results, result)
                mu.Unlock()
            }(sourceID)
        }

        wg.Wait()

        // 更新调度状态
        globalScheduler.mu.Lock()
        globalScheduler.LastRun = time.Now()
        globalScheduler.ActiveCount = len(req.Sources)
        globalScheduler.mu.Unlock()

        duration := time.Since(startTime)

        c.JSON(http.StatusOK, gin.H{
            "code": 200,
            "message": "refresh completed",
            "data": map[string]interface{}{
                "sources_refreshed": len(req.Sources),
                "total_duration_ms": duration.Milliseconds(),
                "results": results,
            },
        })
    }
}

// runBackgroundRefresh 运行后台刷新任务
func runBackgroundRefresh(svc *service.SourceService, sources []string, intervalStr string) {
    interval, err := time.ParseDuration(intervalStr)
    if err != nil {
        interval = 20 * time.Minute // 默认20分钟
    }

    ticker := time.NewTicker(interval)
    defer ticker.Stop()

    // 如果没有指定sources，则获取所有活跃数据源
    if len(sources) == 0 {
        activeSources := svc.GetActiveSources()
        for _, config := range activeSources {
            sources = append(sources, config.ID)
        }
    }

    globalScheduler.mu.Lock()
    globalScheduler.NextRun = time.Now().Add(interval)
    globalScheduler.ActiveCount = len(sources)
    globalScheduler.mu.Unlock()

    for {
        select {
        case <-ticker.C:
            globalScheduler.mu.Lock()
            if !globalScheduler.IsRunning {
                globalScheduler.mu.Unlock()
                return
            }
            globalScheduler.LastRun = time.Now()
            globalScheduler.NextRun = time.Now().Add(interval)
            globalScheduler.mu.Unlock()

            // 执行刷新
            refreshSources(svc, sources)

            nlog.L().Info("background.refresh.completed",
                zap.Strings("sources", sources),
                zap.Duration("interval", interval),
            )

        default:
            globalScheduler.mu.RLock()
            isRunning := globalScheduler.IsRunning
            globalScheduler.mu.RUnlock()

            if !isRunning {
                return
            }

            time.Sleep(1 * time.Second)
        }
    }
}

// refreshSources 刷新指定数据源
func refreshSources(svc *service.SourceService, sources []string) {
    var wg sync.WaitGroup
    semaphore := make(chan struct{}, 3) // 限制并发数为3

    for _, sourceID := range sources {
        wg.Add(1)
        go func(id string) {
            defer wg.Done()
            semaphore <- struct{}{}
            defer func() { <-semaphore }()

            _, err := svc.GetSource(id, true) // 强制刷新
            if err != nil {
                nlog.L().Error("refresh.source.failed",
                    zap.String("source_id", id),
                    zap.Error(err))
            }
        }(sourceID)
    }

    wg.Wait()
}

func MCP() gin.HandlerFunc {
    return func(c *gin.Context) {
        nlog.L().Info("mcp.request", zap.String("path", c.Request.URL.Path), zap.String("method", c.Request.Method))
        c.JSON(http.StatusNotImplemented, gin.H{"code": 501, "message": "not implemented"})
    }
}

// APIDocumentation 返回API文档页面

// GetCacheStats 获取缓存统计
func GetCacheStats(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        stats := map[string]interface{}{
            "code":    200,
            "message": "success",
            "data": map[string]interface{}{
                "architecture": "dual_layer_cache",
                "supported_sources": 35, // 总共35种映射
                "mappings":         svc.GetMappings(),
                "available":         "true",
            },
        }
        c.JSON(http.StatusOK, stats)
    }
}
