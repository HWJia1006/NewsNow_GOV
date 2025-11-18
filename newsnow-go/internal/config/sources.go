package config

import (
	"encoding/json"
	"fmt"
	"os"
	"time"
	"newsnow/internal/model"
)

// 默认数据源配置（参考 shared/pre-sources.ts 和 shared/sources.json）
var DefaultSourcesConfig = model.SourceRegistry{
	Sources: map[string]model.SourceConfig{
		"weibo": {
			ID:       "weibo",
			Name:     "微博",
			Title:    "实时热搜",
			Type:     model.SourceTypeHottest,
			Column:   "china",
			Home:     "https://weibo.com",
			Color:    "red",
			Interval: model.TimeDefault, // 10分钟
			IsActive: true,
			CrawlDelay: 3,
		},
		"zhihu": {
			ID:       "zhihu",
			Name:     "知乎",
			Title:    "热榜",
			Type:     model.SourceTypeHottest,
			Column:   "china",
			Home:     "https://www.zhihu.com",
			Color:    "blue",
			Interval: model.TimeDefault, // 10分钟
			IsActive: true,
			CrawlDelay: 3,
		},
		"thepaper": {
			ID:       "thepaper",
			Name:     "澎湃新闻",
			Title:    "澎湃",
			Type:     model.SourceTypeRealtime,
			Column:   "china",
			Home:     "https://www.thepaper.cn",
			Color:    "blue",
			Interval: model.TimeFast, // 5分钟，实时新闻
			IsActive: true,
			CrawlDelay: 2,
		},
		"baidu": {
			ID:       "baidu",
			Name:     "百度",
			Title:    "百度热搜",
			Type:     model.SourceTypeHottest,
			Column:   "china",
			Home:     "https://www.baidu.com",
			Color:    "red",
			Interval: model.TimeDefault, // 10分钟
			IsActive: true,
			CrawlDelay: 3,
		},
		"hackernews": {
			ID:       "hackernews",
			Name:     "Hacker News",
			Title:    "HN",
			Type:     model.SourceTypeHottest,
			Column:   "tech",
			Home:     "https://news.ycombinator.com",
			Color:    "orange",
			Interval: model.TimeCommon, // 30分钟
			IsActive: true,
			CrawlDelay: 2,
		},
		"zaobao": {
			ID:       "zaobao",
			Name:     "联合早报",
			Title:    "早报",
			Type:     model.SourceTypeRealtime,
			Column:   "world",
			Home:     "https://www.zaobao.com.sg",
			Color:    "red",
			Interval: model.TimeSlow, // 30分钟
			IsActive: true,
			CrawlDelay: 5,
		},
		"wallstreetcn": {
			ID:       "wallstreetcn",
			Name:     "华尔街见闻",
			Title:    "华尔街",
			Type:     model.SourceTypeHottest,
			Column:   "finance",
			Home:     "https://wallstreetcn.com",
			Color:    "blue",
			Interval: model.TimeFast, // 5分钟，金融新闻更新较快
			IsActive: true,
			CrawlDelay: 2,
		},
		"cls-telegraph": {
			ID:       "cls-telegraph",
			Name:     "路透社",
			Title:    "路透",
			Type:     model.SourceTypeRealtime,
			Column:   "world",
			Home:     "https://reuters.com",
			Color:    "orange",
			Interval: model.TimeRealtime, // 2分钟，实时新闻
			IsActive: true,
			CrawlDelay: 1,
		},
		"github": {
			ID:       "github",
			Name:     "GitHub",
			Title:    "GitHub Trending",
			Type:     model.SourceTypeHottest,
			Column:   "tech",
			Home:     "https://github.com",
			Color:    "black",
			Interval: model.TimeSlow, // 1小时
			IsActive: true,
			CrawlDelay: 3,
		},
	},
}

// SourceConfigManager 数据源配置管理器
type SourceConfigManager struct {
	registry model.SourceRegistry
	filePath string
}

// NewSourceConfigManager 创建配置管理器
func NewSourceConfigManager(configPath string) *SourceConfigManager {
	return &SourceConfigManager{
		registry: DefaultSourcesConfig,
		filePath: configPath,
	}
}

// LoadFromFile 从文件加载配置
func (scm *SourceConfigManager) LoadFromFile() error {
	if scm.filePath == "" {
		return nil
	}

	if _, err := os.Stat(scm.filePath); os.IsNotExist(err) {
		// 文件不存在，保存默认配置
		return scm.SaveToFile()
	}

	data, err := os.ReadFile(scm.filePath)
	if err != nil {
		return fmt.Errorf("failed to read sources config file: %v", err)
	}

	var registry model.SourceRegistry
	if err := json.Unmarshal(data, &registry); err != nil {
		return fmt.Errorf("failed to unmarshal sources config: %v", err)
	}

	// 合并默认配置和文件配置（以文件配置为主）
	scm.mergeConfigs(registry)
	return nil
}

// SaveToFile 保存配置到文件
func (scm *SourceConfigManager) SaveToFile() error {
	if scm.filePath == "" {
		return nil
	}

	data, err := json.MarshalIndent(scm.registry, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to marshal sources config: %v", err)
	}

	if err := os.WriteFile(scm.filePath, data, 0644); err != nil {
		return fmt.Errorf("failed to write sources config file: %v", err)
	}

	return nil
}

// GetRegistry 获取配置注册表
func (scm *SourceConfigManager) GetRegistry() *model.SourceRegistry {
	return &scm.registry
}

// GetSourceConfig 获取指定数据源配置
func (scm *SourceConfigManager) GetSourceConfig(id string) (model.SourceConfig, bool) {
	return scm.registry.GetSourceConfig(id)
}

// UpdateSourceConfig 更新数据源配置
func (scm *SourceConfigManager) UpdateSourceConfig(config model.SourceConfig) {
	scm.registry.AddSource(config)
}

// GetSourceInterval 获取数据源的刷新间隔
func (scm *SourceConfigManager) GetSourceInterval(id string) time.Duration {
	if config, exists := scm.registry.GetSourceConfig(id); exists {
		return config.Interval
	}
	return model.TimeDefault // 默认10分钟
}

// GetSourceType 获取数据源类型
func (scm *SourceConfigManager) GetSourceType(id string) model.SourceType {
	if config, exists := scm.registry.GetSourceConfig(id); exists {
		return config.Type
	}
	return model.SourceTypeHottest // 默认为热门类型
}

// GetActiveSources 获取所有活跃的数据源
func (scm *SourceConfigManager) GetActiveSources() []model.SourceConfig {
	var active []model.SourceConfig
	for _, config := range scm.registry.Sources {
		if config.IsActive {
			active = append(active, config)
		}
	}
	return active
}

// mergeConfigs 合并配置（以registry为主，保留默认配置中的未定义项）
func (scm *SourceConfigManager) mergeConfigs(registry model.SourceRegistry) {
	for id, newConfig := range registry.Sources {
		if defaultConfig, exists := scm.registry.Sources[id]; exists {
			// 合并配置，保留默认值
			if newConfig.Name == "" {
				newConfig.Name = defaultConfig.Name
			}
			if newConfig.Title == "" {
				newConfig.Title = defaultConfig.Title
			}
			if newConfig.Type == "" {
				newConfig.Type = defaultConfig.Type
			}
			if newConfig.Column == "" {
				newConfig.Column = defaultConfig.Column
			}
			if newConfig.Home == "" {
				newConfig.Home = defaultConfig.Home
			}
			if newConfig.Color == "" {
				newConfig.Color = defaultConfig.Color
			}
			if newConfig.Interval == 0 {
				newConfig.Interval = defaultConfig.Interval
			}
			if newConfig.CrawlDelay == 0 {
				newConfig.CrawlDelay = defaultConfig.CrawlDelay
			}
		}
		scm.registry.Sources[id] = newConfig
	}
}