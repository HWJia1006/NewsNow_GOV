package model

import "time"

// 数据源时间间隔常量（参考 TypeScript 的 Time 对象）
const (
	TimeTest      = 1 * time.Millisecond                           // 测试用
	TimeRealtime  = 2 * time.Minute                               // 实时新闻 2分钟
	TimeFast      = 5 * time.Minute                               // 快速更新 5分钟
	TimeDefault   = 10 * time.Minute                              // 默认 10分钟
	TimeCommon    = 30 * time.Minute                              // 常见 30分钟
	TimeSlow      = 60 * time.Minute                              // 慢速 1小时
)

// TTL 常量
const (
	DefaultTTL = 30 * time.Minute // 默认缓存有效期30分钟
)

// SourceType 数据源类型
type SourceType string

const (
	SourceTypeHottest  SourceType = "hottest"  // 热门榜单类型
	SourceTypeRealtime SourceType = "realtime" // 实时新闻类型
)

// SourceConfig 数据源配置
type SourceConfig struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Title       string     `json:"title,omitempty"`
	Type        SourceType `json:"type"`
	Column      string     `json:"column"`
	Home        string     `json:"home"`
	Color       string     `json:"color,omitempty"`
	Interval    time.Duration `json:"interval"`
	Description string     `json:"desc,omitempty"`
	IsActive    bool       `json:"is_active"`
	CrawlDelay  int        `json:"crawl_delay,omitempty"`
	Method      string     `json:"method,omitempty"`
	Headers     map[string]string `json:"headers,omitempty"`
}

// SourceRegistry 数据源注册表
type SourceRegistry struct {
	Sources map[string]SourceConfig `json:"sources"`
}

// GetSourceConfig 获取指定数据源的配置
func (sr *SourceRegistry) GetSourceConfig(id string) (SourceConfig, bool) {
	config, exists := sr.Sources[id]
	return config, exists
}

// GetSourcesByType 根据类型获取数据源列表
func (sr *SourceRegistry) GetSourcesByType(sourceType SourceType) []SourceConfig {
	var sources []SourceConfig
	for _, config := range sr.Sources {
		if config.Type == sourceType {
			sources = append(sources, config)
		}
	}
	return sources
}

// GetSourcesByColumn 根据栏目获取数据源列表
func (sr *SourceRegistry) GetSourcesByColumn(column string) []SourceConfig {
	var sources []SourceConfig
	for _, config := range sr.Sources {
		if config.Column == column {
			sources = append(sources, config)
		}
	}
	return sources
}

// AddSource 添加数据源配置
func (sr *SourceRegistry) AddSource(config SourceConfig) {
	if sr.Sources == nil {
		sr.Sources = make(map[string]SourceConfig)
	}
	sr.Sources[config.ID] = config
}

// RemoveSource 移除数据源配置
func (sr *SourceRegistry) RemoveSource(id string) {
	delete(sr.Sources, id)
}

// GetAllSources 获取所有数据源配置
func (sr *SourceRegistry) GetAllSources() map[string]SourceConfig {
	return sr.Sources
}

// GetActiveSources 获取所有活跃的数据源
func (sr *SourceRegistry) GetActiveSources() map[string]SourceConfig {
	active := make(map[string]SourceConfig)
	for id, config := range sr.Sources {
		if config.IsActive {
			active[id] = config
		}
	}
	return active
}