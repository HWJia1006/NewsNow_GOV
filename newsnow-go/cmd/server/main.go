package main

import (
	"context"
	"database/sql"
	"flag"
	"fmt"
	"newsnow/internal/ai"
	"newsnow/internal/api"
	"newsnow/internal/config"
	"newsnow/internal/db"
	"newsnow/internal/handler"
	nlog "newsnow/internal/log"
	"newsnow/internal/middleware"
	"newsnow/internal/monitor"
	"newsnow/internal/repo"
	"newsnow/internal/registry"
	"newsnow/internal/service"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

func main() {
	var cfg config.AppConfig
	cp := flag.String("config", "", "")
	flag.Parse()
	if *cp != "" {
		cfg, _ = config.LoadFromFile(*cp)
	} else {
		cfg, _ = config.Load()
	}
	_ = nlog.InitWithFile(cfg.LogLevel, cfg.LogFile)
	if !cfg.Debug {
		gin.SetMode(gin.ReleaseMode)
	}
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(middleware.CORSForDev()) // 添加CORS中间件
	r.Use(middleware.RequestLogger())
	r.Use(middleware.ErrorHandler())

	// Load HTML templates
	r.LoadHTMLGlob("internal/templates/*.html")
	monitor.Init()
	r.GET("/healthz", handler.Health())
	r.GET("/health", api.Health())
	r.GET("/metrics", api.Metrics())
	r.GET("/api/latest", handler.Latest(cfg.Version))

	// 使用优化的数据库连接
	sqlDB, err := db.Connect()
	if err != nil {
		nlog.L().Fatal("failed to connect database", zap.Error(err))
	}

	// 创建GORM适配器以保持向后兼容
	gormAdapter, err := repo.NewGormAdapter(sqlDB)
	if err != nil {
		nlog.L().Warn("failed to create GORM adapter", zap.Error(err))
	}

	// 创建优化的缓存仓库
	var cacheRepo repo.CacheRepository
	cacheRepo = repo.NewCacheRepoAdapter(sqlDB)

	// 显示缓存配置信息
	nlog.L().Info("cache configuration",
		zap.Bool("enabled", cfg.EnableCache),
		zap.Bool("init_table", cfg.InitTable),
		zap.Duration("ttl_minutes", time.Duration(cfg.CacheTTLMillis)/time.Minute),
		zap.Duration("interval_minutes", time.Duration(cfg.IntervalDefaultMillis)/time.Minute),
		zap.Bool("optimized_cache", cacheRepo.IsOptimized()),
	)

	// 根据配置设置缓存启用状态
	cacheRepo.SetEnabled(cfg.EnableCache)

	// 初始化缓存表（如果需要）
	if cfg.InitTable {
		if err := cacheRepo.Init(); err != nil {
			nlog.L().Error("failed to initialize cache table", zap.Error(err))
		} else {
			nlog.L().Info("cache table initialized successfully")
		}
	}

	// 显示缓存配置信息
	nlog.L().Info("cache configuration",
		zap.Bool("enabled", cfg.EnableCache),
		zap.Bool("init_table", cfg.InitTable),
		zap.Duration("ttl_minutes", time.Duration(cfg.CacheTTLMillis)/time.Minute),
		zap.Duration("interval_minutes", time.Duration(cfg.IntervalDefaultMillis)/time.Minute),
	)

	var runRepo *repo.FetchRunRepo
	if gormAdapter != nil {
		runRepo = repo.NewFetchRunRepo(gormAdapter.GetGormDB())
	}
	svc := service.NewSourceService(cacheRepo, runRepo, cfg.CacheTTLMillis, cfg.IntervalDefaultMillis, cfg.Mode)
	if cfg.Mode != "test" {
		platCfg, perr := ai.LoadPlatformsConfig("config/ai_platforms.json")
		if perr == nil {
			reg := ai.NewAdapterRegistry(platCfg, nil)
			svc.AttachAI(ai.NewAIRequestHandler(reg, nil))
			reloader, _ := ai.NewHotReloader("config/ai_platforms.json", 5*time.Second, func(pc *ai.PlatformConfig) { reg.Update(pc) })
			if reloader != nil {
				reloader.Start()
			}
		}
	}

	// 初始化新的源架构
	if err := registry.InitNewSources(); err != nil {
		nlog.L().Error("failed to initialize new sources", zap.Error(err))
	}

	if cfg.Mode == "test" {
		// TODO: 实现测试模式
		r.GET("/api/test/realtime", handler.TestRealtime())
		r.GET("/api/test/hot", handler.TestHot())
		r.GET("/api/test/following", handler.TestFollowing())
		r.GET("/api/test/list", handler.TestList())
		r.GET("/api/test/detail", handler.TestDetail())
		r.GET("/api/test/empty", handler.TestEmpty())
		r.GET("/api/test/error", handler.TestError())
		r.GET("/api/test/search", handler.TestSearch())
		r.GET("/api/test/slow", handler.TestSlow())
		r.GET("/api/test/tags", handler.TestTags())
		r.GET("/api/test/banner", handler.TestBanner())
		r.GET("/api/test/grid", handler.TestGrid())
		r.GET("/api/test/metrics", handler.TestMetrics())
		r.GET("/api/test/crawler.report", handler.TestCrawlerReport())
	}
	r.GET("/api/s", handler.SourceGet(svc))
	r.GET("/api/s/:id", middleware.ConcurrencyLimiter(), middleware.LatestGuard(), api.SGet(svc))
	r.POST("/api/s/entire", middleware.ConcurrencyLimiter(), middleware.ValidateBatchBody(), api.EntireBatch(svc, cacheRepo))
	r.GET("/api/proxy/img.png", handler.ProxyImage())
	r.POST("/api/mcp", handler.MCP())
	r.GET("/api/s/run", handler.SourceRun(runRepo))
	r.GET("/api/s/run/all", handler.SourceRunAll(runRepo))
	r.GET("/api/s/run/stats", handler.SourceRunStats(runRepo))
	r.GET("/api/s/run/stats/source", handler.SourceRunStatsForSource(runRepo))
	r.GET("/api/s/run/stats/bucket", handler.SourceRunStatsBuckets(runRepo))
	r.GET("/api/s/run/stats/bucket/source", handler.SourceRunStatsBucketsForSource(runRepo))
	r.GET("/api/cache/stats", handler.CacheStats(svc))
	r.POST("/api/cache/clear", handler.ClearCache(svc))
	// 数据库监控和管理API
	r.GET("/api/db/stats", api.DatabaseStats())
	r.GET("/api/db/health", api.DatabaseHealth())
	r.GET("/api/sources", handler.GetSourceConfigs(svc))
	r.GET("/api/sources/:id", handler.GetSourceConfig(svc))
	r.PUT("/api/sources/:id", handler.UpdateSourceConfig(svc))
	r.GET("/api/s-enhanced", handler.EnhancedSourceGet(svc))
	r.POST("/api/s-enhanced/entire", handler.EnhancedEntireBatch(svc))
	r.GET("/api/cache/timestamps", handler.CacheTimestamps(svc))
	// Refresh scheduling management APIs
	r.GET("/api/refresh/status", handler.RefreshStatus())
	r.POST("/api/refresh/start", handler.RefreshStart(svc))
	r.POST("/api/refresh/stop", handler.RefreshStop())
	r.POST("/api/refresh/now", handler.RefreshNow(svc))
	addr := fmt.Sprintf(":%d", cfg.Port)
	nlog.L().Info("server.start", zap.String("addr", addr), zap.String("version", cfg.Version))

	// 设置优雅关闭
	setupGracefulShutdown(sqlDB, cacheRepo)

	_ = r.Run(addr)
}

// setupGracefulShutdown 设置优雅关闭
func setupGracefulShutdown(sqlDB *sql.DB, cacheRepo repo.CacheRepository) {
	// 监听系统信号
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		<-quit
		nlog.L().Info("shutdown signal received, starting graceful shutdown...")

		// 创建关闭上下文，超时30秒
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		// 执行优雅关闭
		gracefulShutdown(ctx, sqlDB, cacheRepo)

		nlog.L().Info("server shutdown completed")
		os.Exit(0)
	}()
}

// gracefulShutdown 优雅关闭处理
func gracefulShutdown(ctx context.Context, sqlDB *sql.DB, cacheRepo repo.CacheRepository) {
	nlog.L().Info("shutting down gracefully...")

	// 关闭缓存仓库
	if cacheRepo != nil {
		if adapter, ok := cacheRepo.(*repo.CacheRepoAdapter); ok {
			if optimized := adapter.GetOptimizedRepo(); optimized != nil {
				if err := optimized.Close(); err != nil {
					nlog.L().Error("failed to close optimized cache repo", zap.Error(err))
				} else {
					nlog.L().Info("optimized cache repo closed")
				}
			}
		}
	}

	// 关闭数据库连接
	if sqlDB != nil {
		if err := sqlDB.Close(); err != nil {
			nlog.L().Error("failed to close database", zap.Error(err))
		} else {
			nlog.L().Info("database connection closed")
		}
	}

	// 关闭数据库管理器
	if err := db.Close(); err != nil {
		nlog.L().Error("failed to close database manager", zap.Error(err))
	} else {
		nlog.L().Info("database manager closed")
	}

	nlog.L().Info("graceful shutdown completed")
}
