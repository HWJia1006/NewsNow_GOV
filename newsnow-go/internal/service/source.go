package service

import (
	"context"
	"errors"
	"encoding/json"
	"time"
	"newsnow/internal/model"
	"newsnow/internal/repo"
	"newsnow/internal/registry"
	"newsnow/internal/ai"
	"newsnow/internal/config"
	"newsnow/internal/monitor"
)

type SourceService struct {
	cacheRepo         repo.CacheRepository
	runRepo           *repo.FetchRunRepo
	frontendCache     *model.FrontendCache
	configManager     *config.SourceConfigManager
	ttlMillis         int64
	intervalMillis    int64
	aiHandler         *ai.AIRequestHandler
	aiHot             map[string]bool
	mode              string
	lastFetch         map[string]int64
}

func NewSourceService(cache repo.CacheRepository, run *repo.FetchRunRepo, ttlMillis int64, intervalMillis int64, mode string) *SourceService {
	frontendCache := model.NewFrontendCache(5 * time.Minute)
	configManager := config.NewSourceConfigManager("config/sources.json")

	if err := configManager.LoadFromFile(); err != nil {
		configManager = config.NewSourceConfigManager("")
	}

	return &SourceService{
		cacheRepo:      cache,
		runRepo:        run,
		frontendCache:  frontendCache,
		configManager:  configManager,
		ttlMillis:      ttlMillis,
		intervalMillis: intervalMillis,
		mode:           mode,
		lastFetch:      map[string]int64{},
		aiHot: map[string]bool{
			"weibo": true, "zhihu": true, "wallstreetcn-quick": true, "cls-telegraph": true, "zaobao": true, "hackernews": true, "baidu": true, "thepaper": true,
		},
	}
}

func (s *SourceService) IntervalMillis() int64 { return s.intervalMillis }

func (s *SourceService) GetSource(id string, latest bool) (model.SourceResponse, error) {
	now := time.Now().UnixMilli()

	// Test mode handling
	if s.mode == "test" {
		f, exists := registry.Get(id)
		if !exists { return model.SourceResponse{}, errors.New("source not found") }
		start := time.Now()
		fetched, ferr := f(context.Background())
		if ferr != nil { return model.SourceResponse{}, ferr }
		if len(fetched) > 0 {
			fetched = fetched[:1]
			if fetched[0].Extra == nil { fetched[0].Extra = map[string]interface{}{} }
			fetched[0].Extra["test_validation"] = map[string]interface{}{
				"mode": s.mode,
				"source_id": id,
				"checks": map[string]bool{
					"has_id": fetched[0].ID != "",
					"has_title": fetched[0].Title != "",
					"has_url": fetched[0].URL != "",
				},
				"fetched_count": 1,
				"duration_ms": int(time.Since(start).Milliseconds()),
				"timestamp": now,
			}
		}
		if s.runRepo != nil { _ = s.runRepo.Record(id, len(fetched), "success", int(time.Since(start).Milliseconds())) }
		return model.SourceResponse{Status: "success", ID: id, UpdatedTime: now, Items: fetched}, nil
	}

	// 前端内存缓存检查
	if !latest {
		if cachedData, found := s.frontendCache.Get(id); found {
			if response, ok := cachedData.(model.SourceResponse); ok {
				monitor.Hit(id)
				if s.runRepo != nil { _ = s.runRepo.Record(id, len(response.Items), "frontend_cache", 0) }
				return response, nil
			}
		}
	}

	// 后端数据库缓存检查
	items, updated, ok, err := s.cacheRepo.Get(id)
	if err != nil {
		// 缓存访问错误，继续尝试获取新数据
		items = nil
		ok = false
	}

	// TTL验证和缓存命中处理
	if ok && !latest {
		// 检查缓存是否过期 (TTL = 30分钟 = 1800000毫秒)
		if now-updated < s.ttlMillis {
			response := model.SourceResponse{Status: "cache", ID: id, UpdatedTime: updated, Items: items}
			// 更新前端缓存
			s.frontendCache.Set(id, response)
			monitor.Hit(id)
			if s.runRepo != nil { _ = s.runRepo.Record(id, len(items), "cache", 0) }
			return response, nil
		}
	}

	// 检查数据源是否存在
	f, exists := registry.Get(id)
	if !exists {
		// 如果源不存在但有缓存，返回缓存数据作为降级
		if ok {
			response := model.SourceResponse{Status: "cache", ID: id, UpdatedTime: updated, Items: items}
			s.frontendCache.Set(id, response)
			if s.runRepo != nil { _ = s.runRepo.Record(id, len(items), "cache", 0) }
			return response, nil
		}
		if s.runRepo != nil { _ = s.runRepo.Record(id, 0, "error", 0) }
		return model.SourceResponse{}, errors.New("source not found")
	}

	// 执行数据源获取
	start := time.Now()
	fetched, ferr := f(context.Background())

	if ferr != nil {
		// 如果获取失败且有缓存数据，返回缓存作为降级
		if ok {
			response := model.SourceResponse{Status: "cache", ID: id, UpdatedTime: updated, Items: items}
			s.frontendCache.Set(id, response)
			monitor.Hit(id)
			if s.runRepo != nil { _ = s.runRepo.Record(id, len(items), "cache", int(time.Since(start).Milliseconds())) }
			return response, nil
		}
		if s.runRepo != nil { _ = s.runRepo.Record(id, 0, "error", int(time.Since(start).Milliseconds())) }
		return model.SourceResponse{}, ferr
	}

	// 数据处理 - 限制返回条目数量
	if len(fetched) > 30 {
		fetched = fetched[:30]
	}

	// AI处理（如果启用）
	if s.aiHandler != nil && s.aiHot[id] {
		fetched = s.evaluateAndSummarize(context.Background(), id, fetched)
	}

	// 更新后端缓存
	_ = s.cacheRepo.Set(id, fetched)
	s.lastFetch[id] = now

	// 构建响应
	response := model.SourceResponse{
		Status:     "success",
		ID:         id,
		UpdatedTime: now,
		Items:      fetched,
	}

	// 更新前端缓存
	s.frontendCache.Set(id, response)

	// 记录统计
	monitor.Miss(id)
	monitor.Observe(id, int(time.Since(start).Milliseconds()))
	if s.runRepo != nil { _ = s.runRepo.Record(id, len(fetched), "success", int(time.Since(start).Milliseconds())) }

	return response, nil
}

// 其他方法保持不变...

func (s *SourceService) GetEntire(ids []string, latest bool) (map[string]model.SourceResponse, error) {
	results := make(map[string]model.SourceResponse)

	for _, id := range ids {
		response, err := s.GetSource(id, latest)
		if err != nil {
			response = model.SourceResponse{
				Status:      "error",
				ID:          id,
				UpdatedTime: time.Now().UnixMilli(),
				Items:       []model.NewsItem{},
			}
		}
		results[id] = response
	}

	return results, nil
}

func (s *SourceService) GetEnhancedSource(id string, latest bool) (model.EnhancedSourceResponse, error) {
	response, err := s.GetSource(id, latest)
	if err != nil {
		return model.EnhancedSourceResponse{}, err
	}

	config, exists := s.configManager.GetSourceConfig(id)
	if !exists {
		config = model.SourceConfig{
			Type:     model.SourceTypeHottest,
			Interval: time.Duration(s.intervalMillis) * time.Millisecond,
		}
	}

	enhanced := model.ToEnhancedResponse(response, string(config.Type), config.Interval)
	return enhanced, nil
}

func (s *SourceService) GetEnhancedEntire(ids []string, latest bool) (map[string]model.EnhancedSourceResponse, error) {
	results := make(map[string]model.EnhancedSourceResponse)

	for _, id := range ids {
		enhanced, err := s.GetEnhancedSource(id, latest)
		if err != nil {
			enhanced = model.EnhancedSourceResponse{
				Status:      "error",
				ID:          id,
				UpdatedTime: time.Now().UnixMilli(),
				Items:       []model.NewsItem{},
			}
		}
		results[id] = enhanced
	}

	return results, nil
}

func (s *SourceService) GetCacheTimestampInfos(ids []string) []model.CacheTimestampInfo {
	var infos []model.CacheTimestampInfo

	for _, id := range ids {
		config, _ := s.configManager.GetSourceConfig(id)
		_, updated, ok, err := s.cacheRepo.Get(id)
		if err != nil || !ok {
			updated = 0
		}

		interval := config.Interval
		if interval == 0 {
			interval = time.Duration(s.intervalMillis) * time.Millisecond
		}

		info := model.GetCacheTimestampInfo(id, updated, interval)
		infos = append(infos, info)
	}

	return infos
}

func (s *SourceService) GetFrontendCacheStats() map[string]interface{} {
	return s.frontendCache.GetStats()
}

func (s *SourceService) ClearFrontendCache() {
	s.frontendCache.Clear()
}

func (s *SourceService) SetCacheEnabled(enabled bool) {
	s.cacheRepo.SetEnabled(enabled)
}

func (s *SourceService) GetSourceConfig(id string) (model.SourceConfig, bool) {
	return s.configManager.GetSourceConfig(id)
}

func (s *SourceService) GetAllSourceConfigs() map[string]model.SourceConfig {
	return s.configManager.GetRegistry().GetAllSources()
}

func (s *SourceService) GetSourcesByType(sourceType model.SourceType) []model.SourceConfig {
	return s.configManager.GetRegistry().GetSourcesByType(sourceType)
}

func (s *SourceService) GetSourcesByColumn(column string) []model.SourceConfig {
	return s.configManager.GetRegistry().GetSourcesByColumn(column)
}

func (s *SourceService) UpdateSourceConfig(config model.SourceConfig) {
	s.configManager.UpdateSourceConfig(config)
}

func (s *SourceService) SaveSourceConfigs() error {
	return s.configManager.SaveToFile()
}

func (s *SourceService) GetCacheStats() map[string]interface{} {
	backendStats := s.cacheRepo.GetStats()
	frontendStats := s.frontendCache.GetStats()

	return map[string]interface{}{
		"backend_cache": backendStats,
		"frontend_cache": frontendStats,
		"architecture": "dual_layer_cache",
	}
}

func (s *SourceService) AttachAI(handler *ai.AIRequestHandler) { s.aiHandler = handler }

func (s *SourceService) GetActiveSources() []model.SourceConfig {
	return s.configManager.GetActiveSources()
}

func (s *SourceService) evaluateAndSummarize(ctx context.Context, sourceID string, items []model.NewsItem) []model.NewsItem {
	n := len(items)
	if n > 8 { n = 8 }
	for i := 0; i < n; i++ {
		prompt := buildPrompt(items[i].Title, items[i].URL, sourceID)
		res, err := s.aiHandler.SendMessage(ctx, prompt, nil)
		if err != nil { continue }
		if items[i].Extra == nil { items[i].Extra = make(map[string]interface{}) }
		var obj struct{ Summary string `json:"summary"`; Score float64 `json:"importance_score"` }
		if json.Unmarshal([]byte(res.Content), &obj) == nil && obj.Summary != "" {
			items[i].Extra["ai_summary"] = obj.Summary
			items[i].Extra["ai_importance"] = obj.Score
		} else {
			items[i].Extra["ai_summary"] = res.Content
		}
		items[i].Extra["ai_platform"] = res.Platform
	}
	return items
}

func buildPrompt(title, url, source string) string {
	return "你是资深新闻编辑。请对以下新闻进行总结，并给出重要性分数(0-100)。" +
		"返回一个JSON，字段为 summary 和 importance_score。" +
		"标题:" + title + "；链接:" + url + "；来源:" + source + "。"
}

func (s *SourceService) GetSourceEnhanced(id string, options map[string]interface{}) (model.SourceResponse, error) {
	// 安全获取 forceRefresh 参数，默认为 false
	forceRefresh := false
	if fr, ok := options["forceRefresh"].(bool); ok {
		forceRefresh = fr
	}

	// 转换为标准调用
	return s.GetSource(id, forceRefresh)
}

// 占位符方法，用于兼容
func (s *SourceService) SearchSources(sourceID, query string, options map[string]interface{}) (model.SourceResponse, error) {
	return s.GetSourceEnhanced(sourceID, options)
}

func (s *SourceService) GetHottest(sourceID string, options map[string]interface{}) (model.SourceResponse, error) {
	return s.GetSourceEnhanced(sourceID, options)
}

func (s *SourceService) GetRealtime(sourceID string, options map[string]interface{}) (model.SourceResponse, error) {
	return s.GetSourceEnhanced(sourceID, options)
}

func (s *SourceService) GetMappings() map[string]string {
	return map[string]string{}
}

func (s *SourceService) FormatResponseTime(updatedTime interface{}) interface{} {
	if updatedTime == nil {
		return time.Now().UnixMilli()
	}

	switch v := updatedTime.(type) {
	case int64:
		return v
	case int:
		return int64(v)
	case float64:
		return int64(v)
	case string:
		return v
	default:
		return time.Now().UnixMilli()
	}
}

func (s *SourceService) EnhancedResponse(requestedID string, actualSource string, status string, items []model.NewsItem, updatedTime interface{}) model.SourceResponse {
	now := time.Now().UnixMilli()

	// 格式化更新时间
	formattedTime := s.FormatResponseTime(updatedTime)
	if formattedTime == nil || formattedTime == 0 {
		formattedTime = now
	}

	response := model.SourceResponse{
		Status:     status,
		ID:         requestedID,
		UpdatedTime: formattedTime,
		Items:      items,
	}

	// 添加映射信息（如果使用别名）
	if requestedID != actualSource {
		if response.Items == nil {
			response.Items = []model.NewsItem{}
		}
		for i := range response.Items {
			if response.Items[i].Extra == nil {
				response.Items[i].Extra = make(map[string]interface{})
			}
			response.Items[i].Extra["mapped_from"] = requestedID
			response.Items[i].Extra["actual_source"] = actualSource
		}
	}

	return response
}