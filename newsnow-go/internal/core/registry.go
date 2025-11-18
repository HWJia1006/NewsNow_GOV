package core

import (
	"fmt"
	"sync"
	"newsnow/internal/model"
)

// Registry 源注册表接口
type Registry interface {
	Register(id string, getter SourceGetter)
	Get(id string) (SourceGetter, bool)
	GetAll() map[string]SourceGetter
	List() []string
	Clear()
}

// DefaultRegistry 默认源注册表实现
type DefaultRegistry struct {
	sources map[string]SourceGetter
	mutex   sync.RWMutex
}

// NewRegistry 创建新的注册表
func NewRegistry() Registry {
	return &DefaultRegistry{
		sources: make(map[string]SourceGetter),
	}
}

// Register 注册源
func (r *DefaultRegistry) Register(id string, getter SourceGetter) {
	r.mutex.Lock()
	defer r.mutex.Unlock()
	r.sources[id] = getter
}

// Get 获取源
func (r *DefaultRegistry) Get(id string) (SourceGetter, bool) {
	r.mutex.RLock()
	defer r.mutex.RUnlock()
	getter, exists := r.sources[id]
	return getter, exists
}

// GetAll 获取所有源
func (r *DefaultRegistry) GetAll() map[string]SourceGetter {
	r.mutex.RLock()
	defer r.mutex.RUnlock()

	result := make(map[string]SourceGetter)
	for id, getter := range r.sources {
		result[id] = getter
	}
	return result
}

// List 列出所有源ID
func (r *DefaultRegistry) List() []string {
	r.mutex.RLock()
	defer r.mutex.RUnlock()

	ids := make([]string, 0, len(r.sources))
	for id := range r.sources {
		ids = append(ids, id)
	}
	return ids
}

// Clear 清空注册表
func (r *DefaultRegistry) Clear() {
	r.mutex.Lock()
	defer r.mutex.Unlock()
	r.sources = make(map[string]SourceGetter)
}

// SourceWrapper 源包装器，用于添加额外功能
type SourceWrapper struct {
	Source SourceGetter
	Config *SourceConfig
}

// NewSourceWrapper 创建源包装器
func NewSourceWrapper(source SourceGetter, config *SourceConfig) *SourceWrapper {
	return &SourceWrapper{
		Source: source,
		Config: config,
	}
}

// Get 获取源数据
func (w *SourceWrapper) Get(ctx interface{}) ([]model.NewsItem, error) {
	if w.Source == nil {
		return nil, fmt.Errorf("source is nil")
	}
	return w.Source.Get(ctx)
}

// WrappedRegistry 带配置的注册表
type WrappedRegistry struct {
	registry map[string]*SourceWrapper
	mutex    sync.RWMutex
}

// NewWrappedRegistry 创建带配置的注册表
func NewWrappedRegistry() *WrappedRegistry {
	return &WrappedRegistry{
		registry: make(map[string]*SourceWrapper),
	}
}

// Register 注册带配置的源
func (r *WrappedRegistry) Register(id string, wrapper *SourceWrapper) {
	r.mutex.Lock()
	defer r.mutex.Unlock()
	r.registry[id] = wrapper
}

// RegisterSource 注册源和配置
func (r *WrappedRegistry) RegisterSource(id string, source SourceGetter, config *SourceConfig) {
	wrapper := NewSourceWrapper(source, config)
	r.Register(id, wrapper)
}

// Get 获取源包装器
func (r *WrappedRegistry) Get(id string) (*SourceWrapper, bool) {
	r.mutex.RLock()
	defer r.mutex.RUnlock()
	wrapper, exists := r.registry[id]
	return wrapper, exists
}

// GetSource 获取源
func (r *WrappedRegistry) GetSource(id string) (SourceGetter, bool) {
	wrapper, exists := r.Get(id)
	if !exists {
		return nil, false
	}
	return wrapper.Source, true
}

// GetConfig 获取配置
func (r *WrappedRegistry) GetConfig(id string) (*SourceConfig, bool) {
	wrapper, exists := r.Get(id)
	if !exists {
		return nil, false
	}
	return wrapper.Config, true
}

// GetAll 获取所有源
func (r *WrappedRegistry) GetAll() map[string]SourceGetter {
	r.mutex.RLock()
	defer r.mutex.RUnlock()

	result := make(map[string]SourceGetter)
	for id, wrapper := range r.registry {
		result[id] = wrapper.Source
	}
	return result
}

// List 列出所有源ID
func (r *WrappedRegistry) List() []string {
	r.mutex.RLock()
	defer r.mutex.RUnlock()

	ids := make([]string, 0, len(r.registry))
	for id := range r.registry {
		ids = append(ids, id)
	}
	return ids
}

// GetAllConfigs 获取所有配置
func (r *WrappedRegistry) GetAllConfigs() map[string]*SourceConfig {
	r.mutex.RLock()
	defer r.mutex.RUnlock()

	result := make(map[string]*SourceConfig)
	for id, wrapper := range r.registry {
		result[id] = wrapper.Config
	}
	return result
}

// GetConfigsByColumn 按栏目获取配置
func (r *WrappedRegistry) GetConfigsByColumn(column string) map[string]*SourceConfig {
	r.mutex.RLock()
	defer r.mutex.RUnlock()

	result := make(map[string]*SourceConfig)
	for id, wrapper := range r.registry {
		config := wrapper.Config
		if config != nil && (config.Column == column || (config.Column == "" && column == "default")) {
			result[id] = config
		}
	}
	return result
}