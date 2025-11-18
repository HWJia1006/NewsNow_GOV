package ai

import (
	"context"
	"time"
)

// ProviderType AI提供商类型
type ProviderType string

const (
	ProviderOpenAI  ProviderType = "openai"
	ProviderClaude  ProviderType = "claude"
	ProviderOllama  ProviderType = "ollama"
)

// AIProvider AI提供商配置
type AIProvider struct {
	Enabled     bool              `yaml:"enabled"`
	APIKey      string            `yaml:"api_key"`
	Model       string            `yaml:"model"`
	MaxTokens   int               `yaml:"max_tokens"`
	Temperature float64           `yaml:"temperature"`
	MaxRetries  int               `yaml:"max_retries"`
	Timeout     int               `yaml:"timeout"`
	RateLimit   int               `yaml:"rate_limit"`
	BaseURL     string            `yaml:"base_url,omitempty"`
	Headers     map[string]string `yaml:"headers,omitempty"`
}

// SummarizationConfig 摘要配置
type SummarizationConfig struct {
	Enabled          bool   `yaml:"enabled"`
	MaxSummaryTokens int    `yaml:"max_summary_tokens"`
	MinSummaryTokens int    `yaml:"min_summary_tokens"`
	BatchSize        int    `yaml:"batch_size"`
	ProcessInterval  int    `yaml:"process_interval"`
	QualityPreset    string `yaml:"quality_preset"`
}

// KeywordsConfig 关键词配置
type KeywordsConfig struct {
	Enabled        bool    `yaml:"enabled"`
	MaxKeywords    int     `yaml:"max_keywords"`
	MinConfidence  float64 `yaml:"min_confidence"`
}

// CategorizationConfig 分类配置
type CategorizationConfig struct {
	Enabled            bool     `yaml:"enabled"`
	Categories         []string `yaml:"categories"`
	AllowNewCategories bool     `yaml:"allow_new_categories"`
}

// ImportanceScoringConfig 重要性评分配置
type ImportanceScoringConfig struct {
	Enabled  bool              `yaml:"enabled"`
	Criteria map[string]string `yaml:"criteria"`
}

// AIConfig 完整AI配置
type AIConfig struct {
	Providers          map[ProviderType]*AIProvider    `yaml:"ai_providers"`
	Summarization      SummarizationConfig             `yaml:"summarization"`
	Commentary         struct {
		Enabled   bool    `yaml:"enabled"`
		MaxTokens int     `yaml:"max_tokens"`
		Style     string  `yaml:"style"`
	} `yaml:"commentary"`
	Keywords           KeywordsConfig                  `yaml:"keywords"`
	Categorization     CategorizationConfig            `yaml:"categorization"`
	ImportanceScoring  ImportanceScoringConfig         `yaml:"importance_scoring"`
	Filtering          struct {
		ProfanityFilter  bool     `yaml:"profanity_filter"`
		BlockedKeywords  []string `yaml:"blocked_keywords"`
		MinContentQuality float64  `yaml:"min_content_quality"`
	} `yaml:"filtering"`
	Caching            struct {
		AIResultTTL          int  `yaml:"ai_result_ttl"`
		EnableSimilarityCache bool `yaml:"enable_similarity_cache"`
	} `yaml:"caching"`
	Logging            struct {
		Level            string `yaml:"level"`
		LogAIRequests    bool   `yaml:"log_ai_requests"`
		LogAIResponses   bool   `yaml:"log_ai_responses"`
	} `yaml:"logging"`
	Monitoring         struct {
		SuccessRateThreshold     float64 `yaml:"success_rate_threshold"`
		AvgResponseTimeThreshold int     `yaml:"avg_response_time_threshold"`
		AlertOnFailure           bool    `yaml:"alert_on_failure"`
	} `yaml:"monitoring"`
}

// SummaryResult 摘要结果
type SummaryResult struct {
	Summary   string   `json:"summary"`
	KeyPoints []string `json:"key_points"`
	Language  string   `json:"language"`
}

// KeywordsResult 关键词结果
type KeywordsResult struct {
	Keywords []KeywordItem `json:"keywords"`
	Topics   []string      `json:"topics"`
	Language string        `json:"language"`
}

type KeywordItem struct {
	Word   string  `json:"word"`
	Score  float64 `json:"score"`
}

// CategoryResult 分类结果
type CategoryResult struct {
	Categories []CategoryItem `json:"categories"`
	Language   string         `json:"language"`
}

type CategoryItem struct {
	Name       string  `json:"name"`
	Confidence float64 `json:"confidence"`
}

// ImportanceResult 重要性评分结果
type ImportanceResult struct {
	Importance     int    `json:"importance"`
	Reason         string `json:"reason"`
	ImpactScope    string `json:"impact_scope"`
	ImpactDuration string `json:"impact_duration"`
	Language       string `json:"language"`
}

// OneLinerResult 一句话总结结果
type OneLinerResult struct {
	OneLiner string `json:"one_liner"`
	Language string `json:"language"`
}

// OpenAIRequest OpenAI API请求
type OpenAIRequest struct {
	Model       string      `json:"model"`
	Messages    []Message   `json:"messages"`
	MaxTokens   int         `json:"max_tokens"`
	Temperature float64     `json:"temperature"`
}

type Message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

// OpenAIResponse OpenAI API响应
type OpenAIResponse struct {
	ID      string `json:"id"`
	Object  string `json:"object"`
	Created int64  `json:"created"`
	Model   string `json:"model"`
	Choices []struct {
		Index        int `json:"index"`
		Message      Message `json:"message"`
		FinishReason string `json:"finish_reason"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
		TotalTokens      int `json:"total_tokens"`
	} `json:"usage"`
}

// AIRequestLog AI请求日志
type AIRequestLog struct {
	URL              string        `json:"url"`
	TaskType         string        `json:"task_type"`
	Provider         string        `json:"provider"`
	Model            string        `json:"model"`
	PromptTokens     int           `json:"prompt_tokens"`
	CompletionTokens int           `json:"completion_tokens"`
	TotalTokens      int           `json:"total_tokens"`
	Duration         time.Duration `json:"duration"`
	Success          bool          `json:"success"`
	Error            string        `json:"error,omitempty"`
	Timestamp        time.Time     `json:"timestamp"`
}

// AIProcessor AI处理器接口
type AIProcessor interface {
	// 生成摘要
	GenerateSummary(ctx context.Context, title, content string) (*SummaryResult, error)

	// 提取关键词
	ExtractKeywords(ctx context.Context, title, summary string) (*KeywordsResult, error)

	// 识别分类
	Categorize(ctx context.Context, title, summary string, keywords []string) (*CategoryResult, error)

	// 评分重要性
	ScoreImportance(ctx context.Context, title, summary string, keywords []string, categories []string) (*ImportanceResult, error)

	// 生成一句话总结
	GenerateOneLiner(ctx context.Context, title, summary string) (*OneLinerResult, error)
}

// ContextKey 上下文键
type ContextKey string

const (
	ContextKeyTraceID ContextKey = "trace_id"
)
