package ai

import (
    "bytes"
    "encoding/json"
    "fmt"
    "strings"
    "text/template"
)

// Prompt模板字符串

const (
	// SummarizationPromptTemplate 摘要生成提示模板
	SummarizationPromptTemplate = `请作为专业的新闻摘要专家，帮我分析以下新闻内容并生成摘要。

【任务要求】
1. 用中文总结核心要点（100-200字）
2. 提取3-5个关键信息点
3. 保持客观中立
4. 必须是中文回复

【新闻标题】
{{.Title}}

【新闻来源】
{{.Source}}

【新闻URL】
{{.URL}}

{{if .Extra}}
【补充信息】
{{.Extra}}
{{end}}

【输出格式-JSON】
{
  "summary": "摘要文本",
  "key_points": ["要点1", "要点2", "要点3"],
  "language": "zh"
}`

	// KeywordsPromptTemplate 关键词提取提示模板
	KeywordsPromptTemplate = `请从以下新闻中提取关键词和热门话题。

【任务要求】
1. 提取5-8个核心关键词
2. 识别2-3个热门话题标签
3. 评估每个关键词的热度（0-1）
4. 必须是中文关键词

【新闻标题】
{{.Title}}

【新闻摘要】
{{.Summary}}

【输出格式-JSON】
{
  "keywords": [
    {"word": "关键词1", "score": 0.95},
    {"word": "关键词2", "score": 0.87},
    {"word": "关键词3", "score": 0.72}
  ],
  "topics": ["话题1", "话题2"],
  "language": "zh"
}`

	// CategorizationPromptTemplate 分类识别提示模板
	CategorizationPromptTemplate = `请判断以下新闻最相关的分类。

【可选分类】
- 政治：政府政策、领导人活动、国际关系等
- 经济：金融市场、商业动态、经济政策等
- 科技：AI、芯片、互联网、科学发现等
- 娱乐：影视、音乐、综艺、明星等
- 体育：比赛、运动员、体育活动等
- 国际：国际新闻、外交关系、海外事件等
- 社会：民生、教育、环境、社会事件等

【任务要求】
1. 选择1-3个最相关分类
2. 说明选择理由
3. 给出置信度（0-1）

【新闻标题】
{{.Title}}

【新闻摘要】
{{.Summary}}

【输出格式-JSON】
{
  "categories": [
    {"name": "科技", "confidence": 0.92},
    {"name": "经济", "confidence": 0.75}
  ],
  "language": "zh"
}`

	// ImportancePromptTemplate 重要性评分提示模板
	ImportancePromptTemplate = `请评估这篇新闻的重要性等级。

【评分标准】
1星：一般新闻，影响范围小，时效性短
2星：值得关注的地方性重要新闻
3星：有区域影响的重要新闻或行业动态
4星：全国范围影响的重要新闻或重大事件
5星：具有重大历史意义的突破性新闻或全球事件

【任务要求】
1. 给出1-5星的评分
2. 简要说明评分理由
3. 评估影响范围（local/regional/national/global）
4. 评估影响时长（short/medium/long term）

【新闻标题】
{{.Title}}

【新闻摘要】
{{.Summary}}

【关键词】
{{range .Keywords}}{{.word}} {{end}}

【分类】
{{range .Categories}}{{.name}} {{end}}

【输出格式-JSON】
{
  "importance": 4,
  "reason": "理由说明",
  "impact_scope": "national",
  "impact_duration": "long term",
  "language": "zh"
}`

	// OneLinerPromptTemplate 一句话总结提示模板
	OneLinerPromptTemplate = `请用一句话（30字以内）概括这篇新闻的核心要点。

【任务要求】
1. 不超过30个汉字
2. 包含最关键的信息
3. 简洁有力，有吸引力
4. 必须是中文

【新闻标题】
{{.Title}}

【新闻摘要】
{{.Summary}}

【输出格式-JSON】
{
  "one_liner": "一句话总结",
  "language": "zh"
}`
)

// PromptData Prompt模板数据
type PromptData struct {
	Title       string
	URL         string
	Source      string
	Summary     string
	Extra       string
	Keywords    []KeywordItem
	Categories  []CategoryItem
}

// BuildPrompt 构建Prompt
func BuildPrompt(templateStr string, data PromptData) (string, error) {
	tmpl, err := template.New("prompt").Parse(templateStr)
	if err != nil {
		return "", fmt.Errorf("解析模板失败: %w", err)
	}

	var buf bytes.Buffer
	if err := tmpl.Execute(&buf, data); err != nil {
		return "", fmt.Errorf("执行模板失败: %w", err)
	}

	return buf.String(), nil
}

// BuildSummarizationPrompt 构建摘要生成Prompt
func BuildSummarizationPrompt(data PromptData) (string, error) {
	return BuildPrompt(SummarizationPromptTemplate, data)
}

// BuildKeywordsPrompt 构建关键词提取Prompt
func BuildKeywordsPrompt(data PromptData) (string, error) {
	return BuildPrompt(KeywordsPromptTemplate, data)
}

// BuildCategorizationPrompt 构建分类识别Prompt
func BuildCategorizationPrompt(data PromptData) (string, error) {
	return BuildPrompt(CategorizationPromptTemplate, data)
}

// BuildImportancePrompt 构建重要性评分Prompt
func BuildImportancePrompt(data PromptData) (string, error) {
	return BuildPrompt(ImportancePromptTemplate, data)
}

// BuildOneLinerPrompt 构建一句话总结Prompt
func BuildOneLinerPrompt(data PromptData) (string, error) {
	return BuildPrompt(OneLinerPromptTemplate, data)
}

// ParseAIResponse 解析AI响应
func ParseAIResponse(response string, result interface{}) error {
	// 清理响应（移除可能的markdown code block）
	cleaned := strings.TrimSpace(response)
	cleaned = strings.TrimPrefix(cleaned, "```json")
	cleaned = strings.TrimPrefix(cleaned, "```")
	cleaned = strings.TrimSuffix(cleaned, "```")
	cleaned = strings.TrimSpace(cleaned)

	if err := json.Unmarshal([]byte(cleaned), result); err != nil {
		return fmt.Errorf("解析AI响应失败: %w", err)
	}

	return nil
}
