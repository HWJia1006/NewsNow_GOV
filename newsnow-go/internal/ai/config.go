package ai

import (
    "fmt"
    "os"
    "strconv"
    "strings"
    "time"

    "gopkg.in/yaml.v3"
)

// LoadConfig 加载AI配置
func LoadConfig(configPath string) (*AIConfig, error) {
	data, err := os.ReadFile(configPath)
	if err != nil {
		return nil, fmt.Errorf("读取配置文件失败: %w", err)
	}

	var config AIConfig
	if err := yaml.Unmarshal(data, &config); err != nil {
		return nil, fmt.Errorf("解析YAML失败: %w", err)
	}

	// 处理环境变量替换（如 ${OPENAI_API_KEY}）
	if err := resolveEnvVars(&config); err != nil {
		return nil, fmt.Errorf("解析环境变量失败: %w", err)
	}

	// 验证配置
	if err := validateConfig(&config); err != nil {
		return nil, fmt.Errorf("配置验证失败: %w", err)
	}

	return &config, nil
}

// resolveEnvVars 递归替换配置中的环境变量
func resolveEnvVars(config *AIConfig) error {
    // 处理AI提供商配置
    for _, provider := range config.Providers {
        if provider == nil {
            continue
        }

		// 替换API Key中的环境变量
		if strings.HasPrefix(provider.APIKey, "${") && strings.HasSuffix(provider.APIKey, "}") {
			envVar := strings.TrimPrefix(strings.TrimSuffix(provider.APIKey, "}"), "${")
			envValue := os.Getenv(envVar)
			if envValue == "" {
				return fmt.Errorf("环境变量 %s 未设置", envVar)
			}
			provider.APIKey = envValue
		}

		// 处理Headers中的环境变量
		for key, value := range provider.Headers {
			if strings.Contains(value, "$") {
				provider.Headers[key] = os.ExpandEnv(value)
			}
		}
	}

	return nil
}

// validateConfig 验证配置
func validateConfig(config *AIConfig) error {
	// 检查是否至少有一个AI提供商启用
	hasEnabledProvider := false
	for name, provider := range config.Providers {
		if provider != nil && provider.Enabled {
			if provider.APIKey == "" {
				return fmt.Errorf("AI提供商 %s 已启用但未配置API Key", name)
			}
			if provider.Model == "" {
				return fmt.Errorf("AI提供商 %s 未配置模型", name)
			}
			hasEnabledProvider = true
		}
	}

	if !hasEnabledProvider {
		return fmt.Errorf("未启用任何AI提供商")
	}

	// 验证摘要配置
	if config.Summarization.Enabled {
		if config.Summarization.MaxSummaryTokens <= 0 {
			return fmt.Errorf("max_summary_tokens 必须大于0")
		}
		if config.Summarization.MinSummaryTokens > config.Summarization.MaxSummaryTokens {
			return fmt.Errorf("min_summary_tokens 不能大于 max_summary_tokens")
		}
	}

	// 验证关键词配置
	if config.Keywords.Enabled {
		if config.Keywords.MaxKeywords <= 0 {
			return fmt.Errorf("max_keywords 必须大于0")
		}
	}

	// 验证分类配置
	if config.Categorization.Enabled {
		if len(config.Categorization.Categories) == 0 {
			return fmt.Errorf("categories 列表不能为空")
		}
	}

	return nil
}

// GetPrimaryProvider 获取启用的主要AI提供商
func (c *AIConfig) GetPrimaryProvider() (ProviderType, *AIProvider, error) {
	// 优先级：openai > claude > ollama
	priority := []ProviderType{ProviderOpenAI, ProviderClaude, ProviderOllama}

	for _, providerType := range priority {
		if provider, exists := c.Providers[providerType]; exists && provider.Enabled {
			return providerType, provider, nil
		}
	}

	return "", nil, fmt.Errorf("没有可用的AI提供商")
}

// GetEnabledProviders 获取所有启用的AI提供商
func (c *AIConfig) GetEnabledProviders() map[ProviderType]*AIProvider {
	enabled := make(map[ProviderType]*AIProvider)
	for name, provider := range c.Providers {
		if provider != nil && provider.Enabled {
			enabled[name] = provider
		}
	}
	return enabled
}

// ShouldLogRequests 是否应该记录AI请求
func (c *AIConfig) ShouldLogRequests() bool {
	return c.Logging.LogAIRequests
}

// ShouldLogResponses 是否应该记录AI响应
func (c *AIConfig) ShouldLogResponses() bool {
	return c.Logging.LogAIResponses
}

// GetRequestTimeout 获取请求超时时间（使用主要提供商的超时设置）
func (c *AIConfig) GetRequestTimeout() time.Duration {
	_, provider, err := c.GetPrimaryProvider()
	if err != nil {
		return 30 * time.Second // 默认30秒
	}
	return time.Duration(provider.Timeout) * time.Second
}

// SaveConfig 保存配置到文件
func SaveConfig(config *AIConfig, configPath string) error {
	data, err := yaml.Marshal(config)
	if err != nil {
		return fmt.Errorf("序列化配置失败: %w", err)
	}

	// 确保目录存在
	dir := getDirFromPath(configPath)
	if dir != "" {
		if err := os.MkdirAll(dir, 0755); err != nil {
			return fmt.Errorf("创建配置目录失败: %w", err)
		}
	}

	if err := os.WriteFile(configPath, data, 0644); err != nil {
		return fmt.Errorf("写入配置文件失败: %w", err)
	}

	return nil
}

// LoadConfigFromEnv 从环境变量加载配置（适用于Docker/K8s）
func LoadConfigFromEnv() (*AIConfig, error) {
	config := &AIConfig{
		Providers: make(map[ProviderType]*AIProvider),
	}

	// 读取OpenAI配置
	if apiKey := os.Getenv("OPENAI_API_KEY"); apiKey != "" {
		model := getEnvWithDefault("OPENAI_MODEL", "gpt-3.5-turbo")
		temperature := getEnvFloatWithDefault("OPENAI_TEMPERATURE", 0.7)
		maxTokens := getEnvIntWithDefault("OPENAI_MAX_TOKENS", 1000)
		timeout := getEnvIntWithDefault("OPENAI_TIMEOUT", 30)

		config.Providers[ProviderOpenAI] = &AIProvider{
			Enabled:     true,
			APIKey:      apiKey,
			Model:       model,
			Temperature: temperature,
			MaxTokens:   maxTokens,
			MaxRetries:  getEnvIntWithDefault("OPENAI_MAX_RETRIES", 3),
			Timeout:     timeout,
			RateLimit:   getEnvIntWithDefault("OPENAI_RATE_LIMIT", 60),
		}
	}

	// 设置默认摘要配置
	config.Summarization = SummarizationConfig{
		Enabled:          getEnvBoolWithDefault("AI_SUMMARY_ENABLED", true),
		MaxSummaryTokens: getEnvIntWithDefault("AI_MAX_SUMMARY_TOKENS", 300),
		MinSummaryTokens: getEnvIntWithDefault("AI_MIN_SUMMARY_TOKENS", 100),
		BatchSize:        getEnvIntWithDefault("AI_BATCH_SIZE", 5),
		ProcessInterval:  getEnvIntWithDefault("AI_PROCESS_INTERVAL", 1000),
		QualityPreset:    getEnvWithDefault("AI_QUALITY_PRESET", "balanced"),
	}

	// 验证配置
	if err := validateConfig(config); err != nil {
		return nil, err
	}

	return config, nil
}

// 辅助函数
func getDirFromPath(path string) string {
	idx := len(path) - 1
	for idx >= 0 && path[idx] != '/' && path[idx] != '\\' {
		idx--
	}
	if idx < 0 {
		return ""
	}
	return path[:idx]
}

func getEnvWithDefault(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvIntWithDefault(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intValue, err := strconv.Atoi(value); err == nil {
			return intValue
		}
	}
	return defaultValue
}

func getEnvFloatWithDefault(key string, defaultValue float64) float64 {
	if value := os.Getenv(key); value != "" {
		if floatValue, err := strconv.ParseFloat(value, 64); err == nil {
			return floatValue
		}
	}
	return defaultValue
}

func getEnvBoolWithDefault(key string, defaultValue bool) bool {
	if value := os.Getenv(key); value != "" {
		if boolValue, err := strconv.ParseBool(value); err == nil {
			return boolValue
		}
	}
	return defaultValue
}
