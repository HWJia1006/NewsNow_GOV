package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"sync"
	"time"
	"newsnow/internal/config"
	"newsnow/internal/model"
)

// 刷新结果结构
type RefreshResult struct {
	SourceID    string        `json:"source_id"`
	Status      string        `json:"status"`
	StatusCode  int           `json:"status_code"`
	ItemsCount   int           `json:"items_count"`
	Duration    time.Duration `json:"duration"`
	Error       string        `json:"error,omitempty"`
	Timestamp   int64         `json:"timestamp"`
}

// 刷新配置
type RefreshConfig struct {
	BaseURL    string            `json:"base_url"`
	Timeout    time.Duration     `json:"timeout"`
	Concurrent  int               `json:"concurrent"`
	Headers    map[string]string `json:"headers"`
}

// SourcesConfig 数据源配置
type SourcesConfig struct {
	Sources map[string]model.SourceConfig `json:"sources"`
}

func main() {
	fmt.Println("NewsNow Auto Refresh Script")
	fmt.Println("=================================")

	// 加载配置
	config, err := loadConfig()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	// 加载数据源配置
	sources, err := loadSources()
	if err != nil {
		log.Fatalf("Failed to load sources: %v", err)
	}

	// 统计数据
	totalSources := len(sources.Sources)
	activeSources := countActiveSources(sources)
	failedSources := 0

	fmt.Printf("Configuration loaded:\n")
	fmt.Printf("- Base URL: %s\n", config.BaseURL)
	fmt.Printf("- Timeout: %v\n", config.Timeout)
	fmt.Printf("- Concurrent: %d\n", config.Concurrent)
	fmt.Printf("- Total sources: %d\n", totalSources)
	fmt.Printf("- Active sources: %d\n", activeSources)
	fmt.Printf("- Failed sources: %d\n\n", failedSources)

	// 执行刷新
	startTime := time.Now()
	results := performRefresh(config, sources)
	duration := time.Since(startTime)

	// 输出结果
	fmt.Println("\nRefresh Results:")
	fmt.Println("===============")

	successCount := 0
	var totalItems int

	for _, result := range results {
		status := "✓"
		if result.Error != "" {
			status = "✗"
			failedSources++
		} else {
			successCount++
			totalItems += result.ItemsCount
		}

		fmt.Printf("%s [%s] %s - %d items (%v) (%s)\n",
			status,
			result.SourceID,
			result.Status,
			result.ItemsCount,
			result.Duration,
			formatDuration(result.Duration))
	}

	// 输出统计
	fmt.Println("\nSummary:")
	fmt.Println("========")
	fmt.Printf("Total duration: %v\n", duration)
	fmt.Printf("Success rate: %.1f%% (%d/%d)\n", float64(successCount)/float64(totalSources)*100, successCount, totalSources)
	fmt.Printf("Total items fetched: %d\n", totalItems)
	fmt.Printf("Average items per source: %.1f\n", float64(totalItems)/float64(successCount))

	// 保存结果到文件
	if err := saveResults(results, "refresh_results.json"); err != nil {
		log.Printf("Failed to save results: %v", err)
	} else {
		fmt.Println("Results saved to: refresh_results.json")
	}
}

func loadConfig() (*RefreshConfig, error) {
	config := &RefreshConfig{
		BaseURL:   os.Getenv("NEWSNOW_BASE_URL"),
		Timeout:   30 * time.Second,
		Concurrent: 5,
		Headers:   make(map[string]string),
	}

	// 设置默认值
	if config.BaseURL == "" {
		config.BaseURL = "http://localhost:8080"
	}

	// 设置默认请求头
	if config.Headers["User-Agent"] == "" {
		config.Headers["User-Agent"] = "NewsNow-Refresh-Script/2.0"
	}
	if config.Headers["Content-Type"] == "" {
		config.Headers["Content-Type"] = "application/json"
	}

	return config, nil
}

func loadSources() (*SourcesConfig, error) {
	// 尝试从环境变量获取源配置文件路径
	sourcesPath := os.Getenv("SOURCES_CONFIG_PATH")
	if sourcesPath == "" {
		sourcesPath = "config/sources.json"
	}

	// 检查文件是否存在
	if _, err := os.Stat(sourcesPath); os.IsNotExist(err) {
	// 如果文件不存在，使用默认配置
		log.Printf("Sources config file not found at %s, using default configuration\n", sourcesPath)
		return getDefaultSources(), nil
	}

	data, err := os.ReadFile(sourcesPath)
	if err != nil {
		return nil, fmt.Errorf("failed to read sources config: %v", err)
	}

	var sources SourcesConfig
	if err := json.Unmarshal(data, &sources); err != nil {
		return nil, fmt.Errorf("failed to unmarshal sources config: %v", err)
	}

	return &sources, nil
}

func getDefaultSources() *SourcesConfig {
	// 从配置管理器获取默认源
	sourcesConfig := config.NewSourceConfigManager("")
	registry := sourcesConfig.GetRegistry()

	return &SourcesConfig{
		Sources: registry.GetAllSources(),
	}
}

func countActiveSources(sources *SourcesConfig) int {
	count := 0
	for _, source := range sources.Sources {
		if source.IsActive {
			count++
		}
	}
	return count
}

func performRefresh(config *RefreshConfig, sources *SourcesConfig) []RefreshResult {
	sourceIDs := make([]string, 0, len(sources.Sources))

	// 只处理活跃的数据源
	for id, source := range sources.Sources {
		if source.IsActive {
			sourceIDs = append(sourceIDs, id)
		}
	}

	if len(sourceIDs) == 0 {
		fmt.Println("No active sources to refresh")
		return []RefreshResult{}
	}

	fmt.Printf("Refreshing %d active sources...\n", len(sourceIDs))

	// 创建带缓冲的通道
	resultsChan := make(chan RefreshResult, len(sourceIDs))

	// 创建工作池
	var wg sync.WaitGroup
	semaphore := make(chan struct{}, config.Concurrent)

	for _, sourceID := range sourceIDs {
		wg.Add(1)
		go func(id string) {
			defer wg.Done()
			semaphore <- struct{}{} // 获取信号量
			defer func() { <-semaphore }() // 释放信号量

			result := refreshSingleSource(config, id)
			resultsChan <- result
		}(sourceID)
	}

	// 启动一个 goroutine 来收集结果
	go func() {
		wg.Wait()
		close(resultsChan)
	}()

	// 收集结果
	var results []RefreshResult
	for result := range resultsChan {
		results = append(results, result)
	}

	return results
}

func refreshSingleSource(config *RefreshConfig, sourceID string) RefreshResult {
	start := time.Now()
	result := RefreshResult{
		SourceID:  sourceID,
		Timestamp: start.UnixMilli(),
	}

	// 构建请求URL
	url := fmt.Sprintf("%s/api/s?id=%s", config.BaseURL, sourceID)

	// 创建HTTP请求
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		result.Error = fmt.Sprintf("failed to create request: %v", err)
		result.StatusCode = 0
		result.Duration = time.Since(start)
		return result
	}

	// 设置请求头
	for key, value := range config.Headers {
		req.Header.Set(key, value)
	}

	// 发送请求
	client := &http.Client{
		Timeout: config.Timeout,
	}

	resp, err := client.Do(req)
	if err != nil {
		result.Error = fmt.Sprintf("request failed: %v", err)
		result.StatusCode = 0
		result.Duration = time.Since(start)
		return result
	}
	defer resp.Body.Close()

	result.StatusCode = resp.StatusCode
	result.Duration = time.Since(start)

	// 解析响应
	if resp.StatusCode == http.StatusOK {
		var responseData map[string]interface{}
		if err := json.NewDecoder(resp.Body).Decode(&responseData); err != nil {
			result.Error = fmt.Sprintf("failed to decode response: %v", err)
			result.Status = "decode_error"
		} else {
			result.Status = "success"
			if items, ok := responseData["items"].([]interface{}); ok {
				result.ItemsCount = len(items)
			}
		}
	} else {
		result.Error = fmt.Sprintf("HTTP %d: %s", resp.StatusCode, resp.Status)
		if resp.StatusCode == http.StatusNotFound {
			result.Status = "not_found"
		} else {
			result.Status = "http_error"
		}
	}

	return result
}

func formatDuration(d time.Duration) string {
	if d < time.Microsecond {
		return fmt.Sprintf("%d ns", d.Nanoseconds())
	}
	if d < time.Millisecond {
		return fmt.Sprintf("%d μs", d.Microseconds())
	}
	if d < time.Second {
		return fmt.Sprintf("%.1f ms", float64(d.Nanoseconds())/1000000)
	}
	if d < time.Minute {
		return fmt.Sprintf("%.1f s", d.Seconds())
	}
	if d < time.Hour {
		return fmt.Sprintf("%.1f m", d.Minutes())
	}
	return fmt.Sprintf("%.1f h", d.Hours())
}

func saveResults(results []RefreshResult, filename string) error {
	data, err := json.MarshalIndent(results, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(filename, data, 0644)
}