package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
)

// AppConfig 应用配置
type AppConfig struct {
	Port        string
	DBPath      string
	CacheTTL    time.Duration
	DefaultPage int
	DefaultSize int
}

// NewsItem API返回的新闻条目
type NewsItem struct {
	ID          string                 `json:"id"`
	URL         string                 `json:"url"`
	Title       string                 `json:"title"`
	Source      string                 `json:"source"`
	HotRank     *int                   `json:"hotRank,omitempty"`
	Category    *string                `json:"category,omitempty"`
	PublishTime int64                  `json:"publishTime"`
	FetchTime   int64                  `json:"fetchTime"`
	Extra       map[string]interface{} `json:"extra,omitempty"`
}

// APIResponse API统一响应
type APIResponse struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
	Meta    *Meta       `json:"meta,omitempty"`
}

// Meta 分页元信息
type Meta struct {
	Page      int   `json:"page"`
	Limit     int   `json:"limit"`
	Total     int   `json:"total"`
	TotalPage int   `json:"totalPage"`
}

// CacheItem 缓存项
type CacheItem struct {
	Data      interface{}
	Timestamp time.Time
}

// App 应用实例
type App struct {
	config    *AppConfig
	db        *sql.DB
	cache     map[string]CacheItem
	cacheMutex chan struct{}
}

// NewApp 创建应用实例
func NewApp(config *AppConfig) (*App, error) {
	// 打开数据库
	db, err := sql.Open("sqlite3", config.DBPath)
	if err != nil {
		return nil, fmt.Errorf("打开数据库失败: %w", err)
	}

	// 测试连接
	if err := db.Ping(); err != nil {
		return nil, fmt.Errorf("数据库连接测试失败: %w", err)
	}

	app := &App{
		config:     config,
		db:         db,
		cache:      make(map[string]CacheItem),
		cacheMutex: make(chan struct{}, 1),
	}

	return app, nil
}

// Close 关闭应用
func (app *App) Close() error {
	if app.db != nil {
		return app.db.Close()
	}
	return nil
}

// getCacheKey 生成缓存键
func getCacheKey(path string, params map[string]string) string {
	var parts []string
	parts = append(parts, path)
	for k, v := range params {
		parts = append(parts, fmt.Sprintf("%s=%s", k, v))
	}
	return strings.Join(parts, ":")
}

// getCache 获取缓存
func (app *App) getCache(key string) (interface{}, bool) {
	app.cacheMutex <- struct{}{}
	defer func() { <-app.cacheMutex }()

	item, exists := app.cache[key]
	if !exists {
		return nil, false
	}

	// 检查是否过期
	if time.Since(item.Timestamp) > app.config.CacheTTL {
		delete(app.cache, key)
		return nil, false
	}

	return item.Data, true
}

// setCache 设置缓存
func (app *App) setCache(key string, data interface{}) {
	app.cacheMutex <- struct{}{}
	defer func() { <-app.cacheMutex }()

	app.cache[key] = CacheItem{
		Data:      data,
		Timestamp: time.Now(),
	}
}

// clearExpiredCache 清理过期缓存
func (app *App) clearExpiredCache() {
	app.cacheMutex <- struct{}{}
	defer func() { <-app.cacheMutex }()

	now := time.Now()
	for key, item := range app.cache {
		if now.Sub(item.Timestamp) > app.config.CacheTTL {
			delete(app.cache, key)
		}
	}
}

// Success 成功的响应
func Success(data interface{}, meta *Meta) *APIResponse {
	return &APIResponse{
		Code:    0,
		Message: "success",
		Data:    data,
		Meta:    meta,
	}
}

// Error 错误的响应
func Error(code int, message string) *APIResponse {
	return &APIResponse{
		Code:    code,
		Message: message,
	}
}

// getHottestNews 获取最热门的新闻
// GET /api/newsnow/hottest
func (app *App) getHottestNews(c *gin.Context) {
	// 获取分页参数
	page := app.getPageParam(c)
	limit := app.getLimitParam(c)
	offset := (page - 1) * limit

	// 缓存键
	cacheKey := getCacheKey("/api/newsnow/hottest", map[string]string{
		"page":  strconv.Itoa(page),
		"limit": strconv.Itoa(limit),
	})

	// 尝试从缓存获取
	if cached, found := app.getCache(cacheKey); found {
		c.JSON(http.StatusOK, cached)
		return
	}

	// 查询数据库
	query := `
		SELECT url, title, source, hot_rank, category, publish_time, fetch_time, original_data
		FROM newsnow_news
		WHERE hot_rank IS NOT NULL
		ORDER BY hot_rank ASC, fetch_time DESC
		LIMIT ? OFFSET ?
	`

	rows, err := app.db.Query(query, limit, offset)
	if err != nil {
		c.JSON(http.StatusInternalServerError, Error(500, "查询失败: "+err.Error()))
		return
	}
	defer rows.Close()

	var items []NewsItem
	var total int

	for rows.Next() {
		var item NewsItem
		var originalData string
		var hotRank sql.NullInt64
		var category sql.NullString

		err := rows.Scan(
			&item.URL, &item.Title, &item.Source, &hotRank, &category,
			&item.PublishTime, &item.FetchTime, &originalData,
		)
		if err != nil {
			log.Printf("扫描数据失败: %v", err)
			continue
		}

		// 处理NULL值
		if hotRank.Valid {
			rank := int(hotRank.Int64)
			item.HotRank = &rank
		}
		if category.Valid {
			cat := category.String
			item.Category = &cat
		}

		// 解析original_data中的extra信息
		if originalData != "" {
			var data map[string]interface{}
			if err := json.Unmarshal([]byte(originalData), &data); err == nil {
				// 尝试从extra字段获取更多数据
				if extra, ok := data["extra"].(map[string]interface{}); ok {
					item.Extra = extra
				}
				// 如果extra中没有info，但original_data有相关信息，可以在这里提取
			}
		}

		items = append(items, item)
	}

	// 统计总数
	countQuery := `SELECT COUNT(*) FROM newsnow_news WHERE hot_rank IS NOT NULL`
	if err := app.db.QueryRow(countQuery).Scan(&total); err != nil {
		total = len(items)
	}

	// 构建响应
	totalPage := (total + limit - 1) / limit
	meta := &Meta{
		Page:      page,
		Limit:     limit,
		Total:     total,
		TotalPage: totalPage,
	}

	response := Success(items, meta)

	// 存入缓存
	app.setCache(cacheKey, response)

	c.JSON(http.StatusOK, response)
}

// getNewsByCategory 按分类查询新闻
// GET /api/newsnow/category/:cat
func (app *App) getNewsByCategory(c *gin.Context) {
	category := c.Param("cat")

	// 分类参数验证
	validCategories := []string{"政治", "经济", "科技", "娱乐", "体育", "国际", "社会"}
	isValid := false
	for _, vc := range validCategories {
		if vc == category {
			isValid = true
			break
		}
	}

	if !isValid {
		c.JSON(http.StatusBadRequest, Error(400, "无效的类别，应为: "+strings.Join(validCategories, ", ")))
		return
	}

	// 获取分页参数
	page := app.getPageParam(c)
	limit := app.getLimitParam(c)
	offset := (page - 1) * limit

	// 缓存键
	cacheKey := getCacheKey("/api/newsnow/category/:"+category, map[string]string{
		"page":  strconv.Itoa(page),
		"limit": strconv.Itoa(limit),
	})

	// 尝试从缓存获取
	if cached, found := app.getCache(cacheKey); found {
		c.JSON(http.StatusOK, cached)
		return
	}

	// 查询数据库
	query := `
		SELECT url, title, source, hot_rank, category, publish_time, fetch_time, original_data
		FROM newsnow_news
		WHERE category = ?
		ORDER BY fetch_time DESC, hot_rank ASC
		LIMIT ? OFFSET ?
	`

	rows, err := app.db.Query(query, category, limit, offset)
	if err != nil {
		c.JSON(http.StatusInternalServerError, Error(500, "查询失败: "+err.Error()))
		return
	}
	defer rows.Close()

	var items []NewsItem
	var total int

	for rows.Next() {
		var item NewsItem
		var originalData string
		var hotRank sql.NullInt64

		err := rows.Scan(
			&item.URL, &item.Title, &item.Source, &hotRank, &item.Category,
			&item.PublishTime, &item.FetchTime, &originalData,
		)
		if err != nil {
			log.Printf("扫描数据失败: %v", err)
			continue
		}

		// 处理NULL值
		if hotRank.Valid {
			rank := int(hotRank.Int64)
			item.HotRank = &rank
		}

		// 解析extra信息
		if originalData != "" {
			var data map[string]interface{}
			if err := json.Unmarshal([]byte(originalData), &data); err == nil {
				if extra, ok := data["extra"].(map[string]interface{}); ok {
					item.Extra = extra
				}
			}
		}

		items = append(items, item)
	}

	// 统计总数
	countQuery := `SELECT COUNT(*) FROM newsnow_news WHERE category = ?`
	if err := app.db.QueryRow(countQuery, category).Scan(&total); err != nil {
		total = len(items)
	}

	// 构建响应
	totalPage := (total + limit - 1) / limit
	meta := &Meta{
		Page:      page,
		Limit:     limit,
		Total:     total,
		TotalPage: totalPage,
	}

	response := Success(items, meta)

	// 存入缓存
	app.setCache(cacheKey, response)

	c.JSON(http.StatusOK, response)
}

// getNewsItem 获取单条新闻详情
// GET /api/newsnow/item/:id
func (app *App) getNewsItem(c *gin.Context) {
	id := c.Param("id")

	// 缓存键
	cacheKey := getCacheKey("/api/newsnow/item/:id", map[string]string{
		"id": id,
	})

	// 尝试从缓存获取
	if cached, found := app.getCache(cacheKey); found {
		c.JSON(http.StatusOK, cached)
		return
	}

	// 通过URL查询（因为ID是模拟的，实际应该通过URL匹配）
	// 这里暂时通过URL模糊匹配
	query := `
		SELECT url, title, source, hot_rank, category, publish_time, fetch_time, original_data
		FROM newsnow_news
		WHERE url LIKE ? OR title LIKE ?
		LIMIT 1
	`

	searchPattern := "%" + id + "%"

	var item NewsItem
	var originalData string
	var hotRank sql.NullInt64
	var category sql.NullString

	err := app.db.QueryRow(query, searchPattern, searchPattern).Scan(
		&item.URL, &item.Title, &item.Source, &hotRank, &category,
		&item.PublishTime, &item.FetchTime, &originalData,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, Error(404, "新闻不存在"))
		} else {
			c.JSON(http.StatusInternalServerError, Error(500, "查询失败: "+err.Error()))
		}
		return
	}

	// 处理NULL值
	if hotRank.Valid {
		rank := int(hotRank.Int64)
		item.HotRank = &rank
	}
	if category.Valid {
		cat := category.String
		item.Category = &cat
	}

	// 解析extra信息
	if originalData != "" {
		var data map[string]interface{}
		if err := json.Unmarshal([]byte(originalData), &data); err == nil {
			// 尝试从extra字段获取更多数据
			if extra, ok := data["extra"].(map[string]interface{}); ok {
				item.Extra = extra
			}
		}
	}

	response := Success(item, nil)

	// 存入缓存
	app.setCache(cacheKey, response)

	c.JSON(http.StatusOK, response)
}

// getPageParam 获取分页参数
func (app *App) getPageParam(c *gin.Context) int {
	page := c.DefaultQuery("page", "1")
	pageNum, err := strconv.Atoi(page)
	if err != nil || pageNum < 1 {
		pageNum = 1
	}
	return pageNum
}

// getLimitParam 获取每页条数参数（限制在1-100之间）
func (app *App) getLimitParam(c *gin.Context) int {
	limit := c.DefaultQuery("limit", strconv.Itoa(app.config.DefaultSize))
	limitNum, err := strconv.Atoi(limit)
	if err != nil || limitNum < 1 {
		limitNum = app.config.DefaultSize
	} else if limitNum > 100 {
		limitNum = 100
	}
	return limitNum
}

// setupRoutes 设置路由
func (app *App) setupRoutes(r *gin.Engine) {
	// API路由组
	api := r.Group("/api/newsnow")
	{
		// 获取最热门的新闻
		api.GET("/hottest", app.getHottestNews)

		// 按分类查询
		api.GET("/category/:cat", app.getNewsByCategory)

		// 获取单条新闻详情
		api.GET("/item/:id", app.getNewsItem)
	}

	// 健康检查
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status": "ok",
			"time":   time.Now().Unix(),
		})
	})

	// 根路径
	r.GET("/", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"service": "NewsNow API",
			"version": "1.0.0",
			"endpoints": []string{
				"GET /api/newsnow/hottest",
				"GET /api/newsnow/category/:cat",
				"GET /api/newsnow/item/:id",
				"GET /health",
			},
		})
	})
}

func main() {
	// 配置
	config := &AppConfig{
		Port:        getEnv("PORT", "8080"),
		DBPath:      getEnv("DB_PATH", "data/newsnow.db"),
		CacheTTL:    5 * time.Minute, // 缓存5分钟
		DefaultPage: 1,
		DefaultSize: 20,
	}

	// 创建应用
	app, err := NewApp(config)
	if err != nil {
		log.Fatalf("创建应用失败: %v", err)
	}
	defer app.Close()

	log.Printf("✅ 数据库连接成功: %s", config.DBPath)
	log.Printf("💾 缓存TTL: %v", config.CacheTTL)

	// 定期清理过期缓存
	go func() {
		ticker := time.NewTicker(1 * time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			app.clearExpiredCache()
			log.Println("♻️  过期缓存已清理")
		}
	}()

	// 创建Gin引擎
	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(loggingMiddleware())

	// 设置路由
	app.setupRoutes(r)

	// 启动HTTP服务器
	srv := &http.Server{
		Addr:    ":" + config.Port,
		Handler: r,
	}

	// 优雅关闭
	go func() {
		sig := make(chan os.Signal, 1)
		signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
		<-sig

		log.Println("🛑 正在关闭服务器...")
		if err := srv.Close(); err != nil {
			log.Printf("关闭服务器失败: %v", err)
		}
	}()

	log.Printf("🚀 API服务器启动成功!")
	log.Printf("📡 监听端口: %s", config.Port)
	log.Printf("🌐 地址: http://localhost:%s", config.Port)
	log.Println("═══════════════════════════════════════")
	log.Println("📖 可用API端点:")
	log.Printf("  GET http://localhost:%s/api/newsnow/hottest", config.Port)
	log.Printf("  GET http://localhost:%s/api/newsnow/category/:cat", config.Port)
	log.Printf("  GET http://localhost:%s/api/newsnow/item/:id", config.Port)
	log.Printf("  GET http://localhost:%s/health", config.Port)
	log.Println("═══════════════════════════════════════")

	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("服务器启动失败: %v", err)
	}
}

// loggingMiddleware 日志中间件
func loggingMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		path := c.Request.URL.Path
		raw := c.Request.URL.RawQuery

		if raw != "" {
			path = path + "?" + raw
		}

		// 处理请求
		c.Next()

		// 记录日志
		latency := time.Since(start)
		status := c.Writer.Status()
		method := c.Request.Method
		clientIP := c.ClientIP()

		log.Printf("%s %s %s %d %s", clientIP, method, path, status, latency)
	}
}

// getEnv 获取环境变量，如果不存在则返回默认值
func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}
