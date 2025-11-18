package core

import "newsnow/internal/model"

// SourceGetter 源获取器接口
type SourceGetter interface {
	Get(ctx interface{}) ([]model.NewsItem, error)
}

// SourceGetterFunc 源获取器函数类型
type SourceGetterFunc func(ctx interface{}) ([]model.NewsItem, error)

// Get 实现SourceGetter接口
func (f SourceGetterFunc) Get(ctx interface{}) ([]model.NewsItem, error) {
	return f(ctx)
}

// SourceConfig 源配置
type SourceConfig struct {
	Name     string                 `json:"name"`
	Color    string                 `json:"color"`
	Home     string                 `json:"home"`
	Column   string                 `json:"column,omitempty"`
	Type     string                 `json:"type,omitempty"`
	Disabled bool                   `json:"disabled,omitempty"`
	Sub      map[string]SubSourceConfig `json:"sub,omitempty"`
	Meta     map[string]interface{} `json:"meta,omitempty"`
}

// SubSourceConfig 子源配置
type SubSourceConfig struct {
	Title    string `json:"title"`
	Column   string `json:"column,omitempty"`
	Type     string `json:"type,omitempty"`
	Disabled bool   `json:"disabled,omitempty"`
}