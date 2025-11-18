package ai

import (
    "context"
    "database/sql"
    "encoding/json"
    "fmt"
    "log"
    "strings"
    "sync"
    "time"
)

// Summarizer 摘要生成器
type Summarizer struct {
	config     *AIConfig
	openAI     *OpenAIClient
	db         *sql.DB
	logger     *log.Logger
	cache      *AICache
}

// AICache AI结果缓存
type AICache struct {
	cache      map[string]CacheItem
	ttl        time.Duration
	mutex      sync.RWMutex
}

type CacheItem struct {
	Result    interface{}
	Timestamp time.Time
}

// NewSummarizer 创建摘要生成器
func NewSummarizer(config *AIConfig, db *sql.DB, logger *log.Logger) *Summarizer {
	if logger == nil {
		logger = log.Default()
	}

	// 获取主要提供商（应该是OpenAI）
	_, provider, err := config.GetPrimaryProvider()
	if err != nil {
		logger.Fatalf("获取AI提供商失败: %v", err)
	}

	return &Summarizer{
		config: config,
		openAI: NewOpenAIClient(provider, logger),
		db:     db,
		logger: logger,
		cache: &AICache{
			cache: make(map[string]CacheItem),
			ttl:   time.Duration(config.Caching.AIResultTTL) * time.Minute,
		},
	}
}

// GenerateSummary 为新闻生成摘要
func (s *Summarizer) GenerateSummary(ctx context.Context, item *NewsItem) (*SummaryResult, error) {
	// 1. 检查缓存
	if cached := s.getFromCache(item.URL, "summary"); cached != nil {
		if result, ok := cached.(*SummaryResult); ok {
			s.logger.Printf("[URL: %s] 从缓存获取摘要", item.URL)
			return result, nil
		}
	}

	// 2. 构建Prompt数据
	data := PromptData{
		Title:  item.Title,
		URL:    item.URL,
		Source: item.Source,
	}

	// 如果有extra信息，也加入
	if item.Extra != nil {
		if info, ok := item.Extra.(map[string]interface{}); ok {
			if hover, exists := info["hover"].(string); exists && hover != "" {
				data.Extra = hover
			}
		}
	}

	// 3. 构建Prompt
	prompt, err := BuildSummarizationPrompt(data)
	if err != nil {
		return nil, fmt.Errorf("构建Prompt失败: %w", err)
	}

	// 4. 调用OpenAI API（带重试）
	_, provider, _ := s.config.GetPrimaryProvider()
	response, err := s.openAI.CallWithRetry(ctx, prompt, provider.MaxRetries)
	if err != nil {
		return nil, fmt.Errorf("API调用失败: %w", err)
	}

	// 5. 解析响应
	var result SummaryResult
    if err := ParseAIResponse(response, &result); err != nil {
        if _, ok := cleanMalformedResponse(response, &result); ok {
            s.logger.Printf("[URL: %s] 成功清理并解析响应", item.URL)
        } else {
            return nil, fmt.Errorf("解析AI响应失败: %w", err)
        }
    }

	// 6. 验证结果
	if result.Summary == "" {
		return nil, fmt.Errorf("生成的摘要为空")
	}

	// 7. 存入缓存
	s.setCache(item.URL, "summary", &result)

	// 8. 记录成功日志
	s.logger.Printf("[URL: %s] 摘要生成成功: %d字", item.URL, len(result.Summary))

	return &result, nil
}

// GenerateSummaryForURL 根据URL从数据库读取新闻并生成摘要
func (s *Summarizer) GenerateSummaryForURL(ctx context.Context, url string) (*SummaryResult, error) {
	// 从数据库查询新闻
	query := `
		SELECT title, source, extra, publish_time, fetch_time
		FROM newsnow_news
		WHERE url = ?
		LIMIT 1
	`

	var item NewsItem
	var extraStr sql.NullString

	err := s.db.QueryRowContext(ctx, query, url).Scan(
		&item.Title,
		&item.Source,
		&extraStr,
		&item.PublishTime,
		&item.FetchTime,
	)
	if err != nil {
		return nil, fmt.Errorf("查询新闻失败: %w", err)
	}

	item.URL = url

	// 解析extra字段
	if extraStr.Valid {
		var extra map[string]interface{}
		if err := json.Unmarshal([]byte(extraStr.String), &extra); err == nil {
			item.Extra = extra
		}
	}

	// 生成摘要
	return s.GenerateSummary(ctx, &item)
}

// BatchGenerateSummaries 批量生成摘要
func (s *Summarizer) BatchGenerateSummaries(ctx context.Context, urls []string) (map[string]*SummaryResult, error) {
	results := make(map[string]*SummaryResult)

	for i, url := range urls {
		// 检查上下文是否已取消
		if ctx.Err() != nil {
			return results, ctx.Err()
		}

		result, err := s.GenerateSummaryForURL(ctx, url)
		if err != nil {
			s.logger.Printf("[URL: %s] 生成摘要失败: %v", url, err)
			continue
		}

		results[url] = result

		// 批次间延迟
		if i < len(urls)-1 {
			time.Sleep(time.Duration(s.config.Summarization.ProcessInterval) * time.Millisecond)
		}
	}

	return results, nil
}

// SaveSummaryToDB 将摘要保存到数据库
func (s *Summarizer) SaveSummaryToDB(ctx context.Context, url string, summary *SummaryResult) error {
	// 查询是否已存在
	var exists bool
	checkQuery := `SELECT EXISTS(SELECT 1 FROM deep_news WHERE url = ?)`
	if err := s.db.QueryRowContext(ctx, checkQuery, url).Scan(&exists); err != nil {
		return fmt.Errorf("检查记录失败: %w", err)
	}

	keyPointsJSON, _ := json.Marshal(summary.KeyPoints)
	traceID := generateTraceID()

	if exists {
		// 更新现有记录
		updateQuery := `
			UPDATE deep_news
			SET ai_summary = ?,
				hot_keywords = ?,
				trace_id = ?,
				is_tracked = 1,
				fetch_time = unixepoch()
			WHERE url = ?
		`
		_, err := s.db.ExecContext(ctx, updateQuery,
			summary.Summary,
			string(keyPointsJSON),
			traceID,
			url,
		)
		if err != nil {
			return fmt.Errorf("更新摘要失败: %w", err)
		}
	} else {
		// 插入新记录
		insertQuery := `
			INSERT INTO deep_news (
				url, title, source, ai_summary, hot_keywords, trace_id,
				is_tracked, publish_time, fetch_time
			)
			SELECT url, title, source, ?, ?, ?, 1, publish_time, unixepoch()
			FROM newsnow_news
			WHERE url = ?
		`
		_, err := s.db.ExecContext(ctx, insertQuery,
			summary.Summary,
			string(keyPointsJSON),
			traceID,
			url,
		)
		if err != nil {
			return fmt.Errorf("插入摘要失败: %w", err)
		}
	}

	s.logger.Printf("[URL: %s] 摘要已保存到数据库", url)
	return nil
}

// GetSummaryFromDB 从数据库查询摘要
func (s *Summarizer) GetSummaryFromDB(ctx context.Context, url string) (*SummaryResult, error) {
	query := `
		SELECT ai_summary, hot_keywords
		FROM deep_news
		WHERE url = ? AND is_tracked = 1
		LIMIT 1
	`

	var summaryStr, keywordsStr sql.NullString
	err := s.db.QueryRowContext(ctx, query, url).Scan(&summaryStr, &keywordsStr)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil // 未找到
		}
		return nil, fmt.Errorf("查询摘要失败: %w", err)
	}

	if !summaryStr.Valid {
		return nil, nil // 摘要为空
	}

	result := &SummaryResult{
		Summary:  summaryStr.String,
		Language: "zh",
	}

	// 解析关键词
	if keywordsStr.Valid && keywordsStr.String != "" {
		if err := json.Unmarshal([]byte(keywordsStr.String), &result.KeyPoints); err != nil {
			s.logger.Printf("[URL: %s] 解析关键词失败: %v", url, err)
		}
	}

	return result, nil
}

// GetUnprocessedUrls 获取未处理的新闻URL列表
func (s *Summarizer) GetUnprocessedUrls(ctx context.Context, limit int) ([]string, error) {
	query := `
		SELECT DISTINCT n.url
		FROM newsnow_news n
		LEFT JOIN deep_news d ON n.url = d.url AND d.is_tracked = 1
		WHERE d.url IS NULL
		ORDER BY n.fetch_time DESC
		LIMIT ?
	`

	rows, err := s.db.QueryContext(ctx, query, limit)
	if err != nil {
		return nil, fmt.Errorf("查询未处理URL失败: %w", err)
	}
	defer rows.Close()

	var urls []string
	for rows.Next() {
		var url string
		if err := rows.Scan(&url); err != nil {
			return nil, err
		}
		urls = append(urls, url)
	}

	return urls, nil
}

// GetUnprocessedCount 获取未处理的新闻数量
func (s *Summarizer) GetUnprocessedCount(ctx context.Context) (int, error) {
	var count int
	query := `
		SELECT COUNT(DISTINCT n.url)
		FROM newsnow_news n
		LEFT JOIN deep_news d ON n.url = d.url AND d.is_tracked = 1
		WHERE d.url IS NULL
	`

	err := s.db.QueryRowContext(ctx, query).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("查询未处理数量失败: %w", err)
	}

	return count, nil
}

// getFromCache 从缓存获取
func (s *Summarizer) getFromCache(url, taskType string) interface{} {
	key := fmt.Sprintf("%s:%s", url, taskType)

	s.cache.mutex.RLock()
	defer s.cache.mutex.RUnlock()

	item, exists := s.cache.cache[key]
	if !exists {
		return nil
	}

	// 检查是否过期
	if time.Since(item.Timestamp) > s.cache.ttl {
		return nil
	}

	return item.Result
}

// setCache 设置缓存
func (s *Summarizer) setCache(url, taskType string, result interface{}) {
	key := fmt.Sprintf("%s:%s", url, taskType)

	s.cache.mutex.Lock()
	defer s.cache.mutex.Unlock()

	s.cache.cache[key] = CacheItem{
		Result:    result,
		Timestamp: time.Now(),
	}
}

// ClearExpiredCache 清理过期缓存
func (s *Summarizer) ClearExpiredCache() {
	s.cache.mutex.Lock()
	defer s.cache.mutex.Unlock()

	now := time.Now()
	for key, item := range s.cache.cache {
		if now.Sub(item.Timestamp) > s.cache.ttl {
			delete(s.cache.cache, key)
		}
	}

	s.logger.Printf("清理过期缓存完成，当前缓存条目数: %d", len(s.cache.cache))
}

// cleanMalformedResponse 清理格式错误的响应并尝试解析
// 这是fallback机制，用于处理AI响应不完全是JSON的情况
func cleanMalformedResponse(response string, target interface{}) (interface{}, bool) {
	// 移除markdown格式的json标记
	cleaned := strings.TrimSpace(response)
	cleaned = strings.TrimPrefix(cleaned, "```json")
	cleaned = strings.TrimPrefix(cleaned, "```")
	cleaned = strings.TrimSuffix(cleaned, "```")
	cleaned = strings.TrimSpace(cleaned)

	// 尝试解析
	if err := json.Unmarshal([]byte(cleaned), target); err != nil {
		// 如果仍然失败，尝试提取JSON部分
		start := strings.Index(cleaned, "{")
		end := strings.LastIndex(cleaned, "}")

		if start >= 0 && end >= start {
			jsonPart := cleaned[start : end+1]
			if err := json.Unmarshal([]byte(jsonPart), target); err == nil {
				return target, true
			}
		}
		return nil, false
	}

	return target, true
}

// generateTraceID 生成追踪ID
func generateTraceID() string {
	return fmt.Sprintf("trace_%d_%d",
		time.Now().Unix(),
		time.Now().Nanosecond(),
	)
}

// NewsItem 新闻条目（简化版，避免循环依赖）
type NewsItem struct {
	ID          string
	Title       string
	URL         string
	Source      string
	PublishTime int64
	FetchTime   int64
	Extra       interface{}
}

type RateLimiter struct { rpm int; tokens int; last time.Time; mu sync.Mutex }

func NewRateLimiter(requestsPerMinute int) *RateLimiter { return &RateLimiter{ rpm: requestsPerMinute, tokens: requestsPerMinute, last: time.Now() } }

// Wait 等待获取令牌
func (rl *RateLimiter) Wait(ctx context.Context) error { rl.mu.Lock(); rl.refill(); if rl.tokens>0 { rl.tokens--; rl.mu.Unlock(); return nil }; rl.mu.Unlock(); select { case <-time.After(time.Minute/ time.Duration(rl.rpm)): return nil; case <-ctx.Done(): return ctx.Err() } }

// Allow 检查是否允许请求
func (rl *RateLimiter) Allow() bool { rl.mu.Lock(); defer rl.mu.Unlock(); rl.refill(); if rl.tokens>0 { rl.tokens--; return true }; return false }

func (rl *RateLimiter) refill() { now := time.Now(); elapsed := now.Sub(rl.last); add := int(elapsed.Minutes()*float64(rl.rpm)); if add>0 { rl.tokens += add; if rl.tokens>rl.rpm { rl.tokens = rl.rpm }; rl.last = now } }

// 监控统计逻辑可在独立模块实现
