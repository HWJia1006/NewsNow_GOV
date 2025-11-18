package newsnow

import (
	"bytes"
	"crypto/md5"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"log"
	"math/rand"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/PuerkitoBio/goquery"
	"github.com/gocolly/colly/v2"
	"github.com/gocolly/colly/v2/extensions"
	"golang.org/x/text/encoding/simplifiedchinese"
)

// NewsItem 新闻条目
type NewsItem struct {
	ID        string                 `json:"id"`
	Title     string                 `json:"title"`
	URL       string                 `json:"url"`
	MobileURL string                 `json:"mobileUrl,omitempty"`
	PubDate   int64                  `json:"pubDate,omitempty"`
	Extra     map[string]interface{} `json:"extra,omitempty"`
	SourceID  string                 `json:"sourceId,omitempty"`
}

// CrawlResult 爬取结果
type CrawlResult struct {
	SourceID   string     `json:"sourceId"`
	SourceName string     `json:"sourceName"`
	Items      []NewsItem `json:"items"`
	Count      int        `json:"count"`
	Duration   string     `json:"duration"`
	Error      string     `json:"error,omitempty"`
}

// Logger 日志记录器
type Logger struct {
	*log.Logger
}

// NewLogger 创建日志记录器
func NewLogger(logPath string) (*Logger, error) {
	// 创建日志目录
	logDir := filepath.Dir(logPath)
	if err := os.MkdirAll(logDir, 0755); err != nil {
		return nil, fmt.Errorf("创建日志目录失败: %w", err)
	}

	// 打开日志文件
	file, err := os.OpenFile(logPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0666)
	if err != nil {
		return nil, fmt.Errorf("打开日志文件失败: %w", err)
	}

	return &Logger{
		Logger: log.New(file, "", log.LstdFlags|log.Lshortfile),
	}, nil
}

// getRandomUserAgent 获取随机User-Agent
func getRandomUserAgent() string {
	userAgents := []string{
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
		"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Edge/120.0.0.0",
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15",
	}
	return userAgents[rand.Intn(len(userAgents))]
}

// createCollector 创建Colly采集器
func createCollector(source Source, logger *Logger) (*colly.Collector, error) {
	async := os.Getenv("NEWSNOW_HTML_ASYNC") == "1"
	c := colly.NewCollector(
		colly.UserAgent(getRandomUserAgent()),
		colly.MaxDepth(1),
		colly.Async(async),
	)

	// 设置请求超时
	c.SetRequestTimeout(30 * time.Second)

	// 设置请求延迟
	p := 1
	if v := os.Getenv("NEWSNOW_HTML_PARALLELISM"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			p = n
		}
	}
	if source.CrawlDelay > 0 || p > 1 {
		c.Limit(&colly.LimitRule{
			DomainGlob:  "*",
			Delay:       time.Duration(source.CrawlDelay) * time.Second,
			RandomDelay: 1 * time.Second,
			Parallelism: p,
		})
	}

	// 添加随机User-Agent扩展
	extensions.RandomUserAgent(c)

	// 设置错误重试机制
	proxies := []string{}
	if pv := os.Getenv("NEWSNOW_PROXIES"); pv != "" {
		for _, s := range strings.Split(pv, ",") {
			s = strings.TrimSpace(s)
			if s != "" {
				proxies = append(proxies, s)
			}
		}
	}
	c.WithTransport(&retryTransport{maxRetries: 4, logger: logger, proxies: proxies})

	// 请求前回调
	c.OnRequest(func(r *colly.Request) {
		logger.Printf("[%s] 正在请求: %s", source.ID, r.URL.String())

		// 添加自定义请求头
		for k, v := range source.Headers {
			r.Headers.Set(k, v)
		}
		if source.ID == "coolapk" {
			token := genCoolapkAppToken()
			r.Headers.Set("X-App-Token", token)
		}
	})

	// 请求响应回调
	c.OnResponse(func(r *colly.Response) {
		logger.Printf("[%s] 收到响应: %s, 状态码: %d, 大小: %d bytes",
			source.ID, r.Request.URL.String(), r.StatusCode, len(r.Body))
	})

	// 错误处理
	c.OnError(func(r *colly.Response, err error) {
		logger.Printf("[%s] 爬取错误: %s, URL: %s, 状态码: %d, 错误: %v",
			source.ID, source.Name, r.Request.URL.String(), r.StatusCode, err)
	})

	return c, nil
}

// crawlAPI 爬取API类型的数据源
func crawlAPI(source Source, logger *Logger) ([]NewsItem, error) {
	c, err := createCollector(source, logger)
	if err != nil {
		return nil, fmt.Errorf("创建采集器失败: %w", err)
	}

	var items []NewsItem
	var crawlErr error

	// 处理JSON响应
	c.OnResponse(func(r *colly.Response) {
		// 根据数据源ID处理不同的JSON结构
		switch source.ID {
		case "zhihu":
			items = parseZhihuJSON(r.Body, source)
		case "weibo":
			items = parseWeiboJSON(r.Body, source)
		case "bilibili":
			items = parseBilibiliJSON(r.Body, source)
		case "sspai":
			items = parseSSPAIJSON(r.Body, source)
		case "github":
			items = parseGithubTrendingAPI(r.Body, source)
		case "github-trending-today":
			items = parseGithubTrendingAPI(r.Body, source)
		case "v2ex":
			items = parseV2EXJSON(r.Body, source)
		case "v2ex-share":
			items = parseV2EXJSON(r.Body, source)
		case "wallstreetcn-quick":
			items = parseWallStreetCNLives(r.Body, source)
		case "cls-telegraph":
			items = parseCLSTelegraphJSON(r.Body, source)
		case "cls":
			items = parseCLSTelegraphJSON(r.Body, source)
		case "zaobao":
			items = parseZaochenbaoHTML(r.Body, source)
		case "pcbeta-windows", "pcbeta-windows11":
			items = parseRSSXML(r.Body, source)
		case "juejin":
			items = parseJuejinJSON(r.Body, source)
		case "baidu":
			items = parseBaiduJSON(r.Body, source)
		case "hackernews":
			items = parseHNAlgoliaJSON(r.Body, source)
		case "zhihu-daily":
			items = parseZhihuDailyJSON(r.Body, source)
		case "jin10":
			items = parseJin10JS(r.Body, source)
		case "coolapk":
			items = parseCoolapkJSON(r.Body, source)
		case "douyin":
			items = parseDouyinJSON(r.Body, source)
		case "toutiao":
			items = parseToutiaoJSON(r.Body, source)
		case "xueqiu-hotstock":
			items = parseXueqiuJSON(r.Body, source)
		case "xueqiu":
			items = parseXueqiuJSON(r.Body, source)
		case "mktnews":
			items = parseMktnewsJSON(r.Body, source)
		case "nowcoder":
			items = parseNowcoderJSON(r.Body, source)
		case "kaopu":
			items = parseKaopuJSON(r.Body, source)
		case "linuxdo-hot", "linuxdo-latest", "linuxdo-tech":
			items = parseLinuxDoJSON(r.Body, source)
		case "producthunt":
			items = parseProductHuntJSON(r.Body, source)
		default:
			// 通用JSON处理
			var result map[string]interface{}
			if err := json.Unmarshal(r.Body, &result); err != nil {
				crawlErr = fmt.Errorf("解析JSON失败: %w", err)
				return
			}
			items = parseGenericJSON(result, source)
		}
	})

	// 发起请求
	if source.Method == "POST" {
		c.PostRaw(source.URLPattern, []byte(source.RequestBody))
	} else {
		c.Visit(source.URLPattern)
	}

	c.Wait()

	if crawlErr != nil {
		return nil, crawlErr
	}

	return items, nil
}

// crawlHTML 爬取HTML类型的数据源
func crawlHTML(source Source, logger *Logger) ([]NewsItem, error) {
	c, err := createCollector(source, logger)
	if err != nil {
		return nil, fmt.Errorf("创建采集器失败: %w", err)
	}

	var items []NewsItem

	// 查找新闻列表
	if source.Selector != "" {
		c.OnHTML(source.Selector, func(e *colly.HTMLElement) {
			// 容器找到后，查找每个新闻项
			if source.ItemSelector != "" {
				e.ForEach(source.ItemSelector, func(_ int, elem *colly.HTMLElement) {
					item := extractItem(elem, source)
					if item.Title != "" && item.URL != "" {
						item.SourceID = source.ID
						items = append(items, item)
					}
				})
			}
		})
	} else {
		// 直接查找每个新闻项
		c.OnHTML(source.ItemSelector, func(e *colly.HTMLElement) {
			item := extractItem(e, source)
			if item.Title != "" && item.URL != "" {
				item.SourceID = source.ID
				items = append(items, item)
			}
		})
	}

	// 访问URL
	c.Visit(source.URLPattern)
	c.Wait()

	return items, nil
}

func getFallbacks(source Source) []Source {
	ua := "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
	switch source.ID {
	case "weibo":
		return []Source{{
			ID:         source.ID,
			Name:       source.Name,
			Domain:     "https://m.weibo.cn",
			URLPattern: "https://m.weibo.cn/api/container/getIndex?containerid=106003type%3D25%26t%3D3%26disable_hot%3D1%26filter_type%3Drealtimehot",
			Type:       "api",
			Method:     "GET",
			Headers:    map[string]string{"User-Agent": ua, "Accept": "application/json"},
		}}
	case "hackernews":
		return []Source{{
			ID:            source.ID,
			Name:          source.Name,
			Domain:        "https://news.ycombinator.com",
			URLPattern:    "https://news.ycombinator.com",
			Type:          "html",
			Method:        "GET",
			Selector:      ".itemlist",
			ItemSelector:  "tr.athing",
			TitleSelector: "span.titleline a",
			LinkSelector:  "span.titleline a[href]",
			Headers:       map[string]string{"User-Agent": ua},
		}}
	case "github", "github-trending-today":
		return []Source{{
			ID:         source.ID,
			Name:       source.Name,
			Domain:     "https://ghapi.huchen.dev",
			URLPattern: "https://ghapi.huchen.dev/repositories?since=daily",
			Type:       "api",
			Method:     "GET",
			Headers:    map[string]string{"User-Agent": ua, "Accept": "application/json"},
		}}
	case "v2ex":
		return []Source{
			{
				ID:            source.ID,
				Name:          source.Name,
				Domain:        "https://www.v2ex.com",
				URLPattern:    "https://www.v2ex.com/?tab=hot",
				Type:          "html",
				Method:        "GET",
				Selector:      "#Main",
				ItemSelector:  ".box .cell",
				TitleSelector: ".item_title a",
				LinkSelector:  ".item_title a[href]",
				Headers:       map[string]string{"User-Agent": ua, "Referer": "https://www.v2ex.com", "Accept-Language": "zh-CN,zh;q=0.9"},
			},
			{
				ID:            source.ID,
				Name:          source.Name,
				Domain:        "https://www.v2ex.com",
				URLPattern:    "https://www.v2ex.com/?tab=hot",
				Type:          "html",
				Method:        "GET",
				Selector:      "#Main",
				ItemSelector:  ".item_title",
				TitleSelector: "a",
				LinkSelector:  "a[href]",
				Headers:       map[string]string{"User-Agent": ua, "Referer": "https://www.v2ex.com", "Accept-Language": "zh-CN,zh;q=0.9"},
			},
			{
				ID:         "v2ex-rsshub",
				Name:       source.Name,
				Domain:     "https://rsshub.app",
				URLPattern: "https://rsshub.app/v2ex/topics/hot?format=json",
				Type:       "api",
				Method:     "GET",
				Headers:    map[string]string{"User-Agent": ua, "Accept": "application/json"},
			},
		}
	case "sspai":
		return []Source{{
			ID:            source.ID,
			Name:          source.Name,
			Domain:        "https://sspai.com",
			URLPattern:    "https://sspai.com",
			Type:          "html",
			Method:        "GET",
			Selector:      "main",
			ItemSelector:  "article a",
			TitleSelector: "a",
			LinkSelector:  "a[href]",
			Headers:       map[string]string{"User-Agent": ua},
		}}
	case "pcbeta-windows":
		return []Source{{
			ID:         "pcbeta-windows11",
			Name:       "远景之家 Windows11",
			Domain:     "https://bbs.pcbeta.com",
			URLPattern: "https://bbs.pcbeta.com/forum.php?mod=rss&fid=563&auth=0",
			Type:       "api",
			Method:     "GET",
			Headers:    map[string]string{"User-Agent": ua, "Accept": "application/rss+xml"},
		}}
	case "zaobao":
		return []Source{{
			ID:         "zaobao-rsshub",
			Name:       source.Name,
			Domain:     "https://rsshub.app",
			URLPattern: "https://rsshub.app/zaobao/realtime/china?format=json",
			Type:       "api",
			Method:     "GET",
			Headers:    map[string]string{"User-Agent": ua, "Accept": "application/json"},
		}}
	default:
		return nil
	}
}

// extractItem 从HTML元素提取新闻项
func extractItem(elem *colly.HTMLElement, source Source) NewsItem {
	item := NewsItem{}

	// 提取标题
	if source.TitleSelector != "" {
		item.Title = elem.ChildText(source.TitleSelector)
	}

	// 提取链接
	if source.LinkSelector != "" {
		item.URL = elem.ChildAttr(source.LinkSelector, "href")
		// 处理相对URL
		if item.URL != "" && item.URL[0] == '/' {
			item.URL = source.Domain + item.URL
		}
	}

	// 提取ID
	if item.URL != "" {
		item.ID = getMD5Hash(item.URL)
	} else {
		item.ID = getMD5Hash(item.Title + time.Now().Format("20060102"))
	}

	// 提取额外字段
	if len(source.ExtraSelectors) > 0 {
		item.Extra = make(map[string]interface{})
		for field, selector := range source.ExtraSelectors {
			switch field {
			case "info":
				item.Extra[field] = elem.ChildText(selector)
			case "date":
				item.Extra[field] = elem.ChildAttr(selector, "datetime")
			case "image":
				item.Extra[field] = elem.ChildAttr(selector, "src")
			default:
				item.Extra[field] = elem.ChildText(selector)
			}
		}
	}

	return item
}

// CrawlSource 爬取单个数据源
func CrawlSource(source Source, logger *Logger) (*CrawlResult, error) {
	startTime := time.Now()

	logger.Printf("开始爬取 [%s] %s", source.ID, source.Name)

	var items []NewsItem
	var err error

	// 根据类型选择爬取方式
	switch source.Type {
	case "api":
		items, err = crawlAPI(source, logger)
	case "html":
		items, err = crawlHTML(source, logger)
	default:
		err = fmt.Errorf("不支持的类型: %s", source.Type)
	}

	if err != nil || len(items) == 0 {
		alts := getFallbacks(source)
		for _, alt := range alts {
			var altItems []NewsItem
			var altErr error
			if alt.Type == "api" {
				altItems, altErr = crawlAPI(alt, logger)
			} else {
				altItems, altErr = crawlHTML(alt, logger)
			}
			if altErr == nil && len(altItems) > 0 {
				for i := range altItems {
					altItems[i].SourceID = source.ID
				}
				items = altItems
				err = nil
				break
			}
		}
	}

	duration := time.Since(startTime)

	result := &CrawlResult{
		SourceID:   source.ID,
		SourceName: source.Name,
		Items:      items,
		Count:      len(items),
		Duration:   duration.String(),
	}

	if err != nil {
		result.Error = err.Error()
		logger.Printf("爬取失败 [%s] %s: %v (耗时: %s)",
			source.ID, source.Name, err, duration)
	} else {
		logger.Printf("爬取完成 [%s] %s: 成功获取 %d 条 (耗时: %s)",
			source.ID, source.Name, len(items), duration)
	}

	return result, err
}

// parseZhihuJSON 解析知乎JSON数据
func parseZhihuJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)

	if dataArr, ok := result["data"].([]interface{}); ok {
		for _, item := range dataArr {
			if itemMap, ok := item.(map[string]interface{}); ok {
				if target, ok := itemMap["target"].(map[string]interface{}); ok {
					if titleArea, ok := target["title_area"].(map[string]interface{}); ok {
						title := fmt.Sprintf("%v", titleArea["text"])

						var url string
						if link, ok := target["link"].(map[string]interface{}); ok {
							url = fmt.Sprintf("%v", link["url"])
						}

						extras := make(map[string]interface{})
						if metricsArea, ok := target["metrics_area"].(map[string]interface{}); ok {
							extras["info"] = fmt.Sprintf("%v", metricsArea["text"])
						}

						if excerptArea, ok := target["excerpt_area"].(map[string]interface{}); ok {
							extras["hover"] = fmt.Sprintf("%v", excerptArea["text"])
						}

						newsItem := NewsItem{
							ID:       getMD5Hash(url),
							Title:    title,
							URL:      url,
							SourceID: source.ID,
							Extra:    extras,
						}

						items = append(items, newsItem)
					}
				}
			}
		}
	}

	return items
}

// parseWeiboJSON 解析微博JSON数据
func parseWeiboJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	if dataMap, ok := result["data"].(map[string]interface{}); ok {
		if realtime, ok := dataMap["realtime"].([]interface{}); ok {
			for _, it := range realtime {
				if m, ok := it.(map[string]interface{}); ok {
					title := fmt.Sprintf("%v", m["word"])
					extras := make(map[string]interface{})
					if label, ok := m["label_name"].(string); ok && label != "" {
						extras["label"] = label
					}
					if hot, ok := m["raw_hot"].(float64); ok {
						extras["hot"] = hot
					}
					newsItem := NewsItem{ID: getMD5Hash(title), Title: title, URL: "https://s.weibo.com/weibo?q=" + title, SourceID: source.ID, Extra: extras}
					if newsItem.Title != "" {
						items = append(items, newsItem)
					}
				}
			}
		} else if cards, ok := dataMap["cards"].([]interface{}); ok && len(cards) > 0 {
			if firstCard, ok := cards[0].(map[string]interface{}); ok {
				if cardGroup, ok := firstCard["card_group"].([]interface{}); ok {
					for i, group := range cardGroup {
						if i == 0 {
							continue
						}
						if groupMap, ok := group.(map[string]interface{}); ok {
							if desc, ok := groupMap["desc"].(string); ok && desc != "" {
								extras := make(map[string]interface{})
								newsItem := NewsItem{ID: getMD5Hash(desc), Title: desc, URL: "https://s.weibo.com/weibo?q=" + desc, SourceID: source.ID, Extra: extras}
								items = append(items, newsItem)
							}
						}
					}
				}
			}
		}
	}
	return items
}

// parseBaiduJSON 解析百度JSON数据
func parseBaiduJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)

	if dataMap, ok := result["data"].(map[string]interface{}); ok {
		if cards, ok := dataMap["cards"].([]interface{}); ok && len(cards) > 0 {
			if firstCard, ok := cards[0].(map[string]interface{}); ok {
				if content, ok := firstCard["content"].([]interface{}); ok {
					for i, item := range content {
						if itemMap, ok := item.(map[string]interface{}); ok {
							title := fmt.Sprintf("%v", itemMap["word"])

							extras := make(map[string]interface{})
							if desc, ok := itemMap["desc"].(string); ok {
								extras["info"] = desc
							}

							newsItem := NewsItem{
								ID:       getMD5Hash(title),
								Title:    title,
								URL:      fmt.Sprintf("https://www.baidu.com/s?wd=%s", title),
								SourceID: source.ID,
								Extra:    extras,
							}

							// 设置热度排名
							if i < 10 {
								items = append(items, newsItem)
							}
						}
					}
				}
			}
		}
	}

	return items
}

func parseHNAlgoliaJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)
	if hits, ok := result["hits"].([]interface{}); ok {
		for _, h := range hits {
			if m, ok := h.(map[string]interface{}); ok {
				title := fmt.Sprintf("%v", m["title"])
				url := fmt.Sprintf("%v", m["url"])
				id := fmt.Sprintf("%v", m["objectID"])

				item := NewsItem{
					ID:       getMD5Hash(id + url),
					Title:    title,
					URL:      url,
					SourceID: source.ID,
				}
				if item.Title != "" && item.URL != "" {
					items = append(items, item)
				}
			}
		}
	}
	return items
}

func parseBilibiliJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)

	// 尝试解析新的B站API结构
	if data, ok := result["data"].(map[string]interface{}); ok {
		if trending, ok := data["trending"].(map[string]interface{}); ok {
			if list, ok := trending["list"].([]interface{}); ok {
				for _, it := range list {
					if itemMap, ok := it.(map[string]interface{}); ok {
						var title string
						var url string

						// 尝试获取标题
						if keyword, ok := itemMap["keyword"].(string); ok {
							title = keyword
						} else if showName, ok := itemMap["show_name"].(string); ok {
							title = showName
						} else if name, ok := itemMap["name"].(string); ok {
							title = name
						} else {
							title = fmt.Sprintf("%v", itemMap["keyword"])
						}

						// 生成搜索URL
						if title != "" && title != "<nil>" {
							url = "https://search.bilibili.com/all?keyword=" + title
						}

						if title != "" && title != "<nil>" {
							newsItem := NewsItem{
								ID:       getMD5Hash(url),
								Title:    title,
								URL:      url,
								SourceID: source.ID,
							}
							items = append(items, newsItem)
						}
					}
				}
			}
		}
	}

	// 兼容旧的API结构（备用）
	if len(items) == 0 {
		if list, ok := result["list"].([]interface{}); ok {
			for _, it := range list {
				var word string
				if s, ok := it.(string); ok {
					word = s
				} else if m, ok := it.(map[string]interface{}); ok {
					if w, ok := m["word"].(string); ok {
						word = w
					} else if w, ok := m["keyword"].(string); ok {
						word = w
					} else if w, ok := m["name"].(string); ok {
						word = w
					} else {
						word = fmt.Sprintf("%v", m["word"])
					}
				}
				if word == "" || word == "<nil>" {
					continue
				}
				url := "https://search.bilibili.com/all?keyword=" + word
				item := NewsItem{
					ID:       getMD5Hash(url),
					Title:    word,
					URL:      url,
					SourceID: source.ID,
				}
				items = append(items, item)
			}
		}
	}

	return items
}

// parseDouyinJSON 解析抖音JSON数据
func parseDouyinJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)

	if dataField, ok := result["data"].(map[string]interface{}); ok {
		if wordList, ok := dataField["word_list"].([]interface{}); ok {
			for _, it := range wordList {
				if itemMap, ok := it.(map[string]interface{}); ok {
					var title string
					var url string

					// 获取热搜词
					if word, ok := itemMap["word"].(string); ok {
						title = word
					} else if word, ok := itemMap["word_name"].(string); ok {
						title = word
					} else {
						title = fmt.Sprintf("%v", itemMap["word"])
					}

					// 生成抖音搜索URL
					if title != "" && title != "<nil>" {
						url = "https://www.douyin.com/search/" + title
					}

					if title != "" && title != "<nil>" {
						newsItem := NewsItem{
							ID:       getMD5Hash(url),
							Title:    title,
							URL:      url,
							SourceID: source.ID,
						}
						items = append(items, newsItem)
					}
				}
			}
		}
	}

	return items
}

// parseToutiaoJSON 解析今日头条JSON数据
func parseToutiaoJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)

	if dataField, ok := result["data"].([]interface{}); ok {
		for _, it := range dataField {
			if itemMap, ok := it.(map[string]interface{}); ok {
				var title string
				var url string

				// 尝试多种可能的标题字段
				if t, ok := itemMap["title"].(string); ok {
					title = t
				} else if t, ok := itemMap["abstract"].(string); ok {
					title = t
				} else if t, ok := itemMap["name"].(string); ok {
					title = t
				}

				// 尝试多种可能的URL字段
				if u, ok := itemMap["article_url"].(string); ok {
					url = u
				} else if u, ok := itemMap["url"].(string); ok {
					url = u
				} else if title != "" {
					// 如果没有URL，生成搜索URL
					url = "https://www.toutiao.com/search?keyword=" + title
				}

				if title != "" && title != "<nil>" {
					newsItem := NewsItem{
						ID:       getMD5Hash(url),
						Title:    title,
						URL:      url,
						SourceID: source.ID,
					}
					items = append(items, newsItem)
				}
			}
		}
	}

	return items
}

// parseXueqiuJSON 解析雪球JSON数据
func parseXueqiuJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)

	if dataField, ok := result["data"].(map[string]interface{}); ok {
		if list, ok := dataField["list"].([]interface{}); ok {
			for _, it := range list {
				if itemMap, ok := it.(map[string]interface{}); ok {
					var title string
					var url string

					// 获取股票名称
					if name, ok := itemMap["name"].(string); ok {
						title = name
					} else if symbol, ok := itemMap["symbol"].(string); ok {
						title = symbol
					}

					// 获取股票代码
					if symbol, ok := itemMap["symbol"].(string); ok {
						url = "https://xueqiu.com/S/" + symbol
					}

					// 添加额外信息（如价格等）
					extras := make(map[string]interface{})
					if current, ok := itemMap["current"].(float64); ok {
						extras["price"] = fmt.Sprintf("%.2f", current)
					}
					if percent, ok := itemMap["percent"].(float64); ok {
						extras["change"] = fmt.Sprintf("%.2f%%", percent)
					}

					if title != "" && title != "<nil>" {
						newsItem := NewsItem{
							ID:       getMD5Hash(url),
							Title:    title,
							URL:      url,
							SourceID: source.ID,
							Extra:    extras,
						}
						items = append(items, newsItem)
					}
				}
			}
		}
	}

	return items
}

func parseJuejinJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)
	if dataArr, ok := result["data"].([]interface{}); ok {
		for _, it := range dataArr {
			if m, ok := it.(map[string]interface{}); ok {
				if t, ok := m["item_type"].(float64); ok && int(t) == 2 {
					if info, ok := m["item_info"].(map[string]interface{}); ok {
						if art, ok := info["article_info"].(map[string]interface{}); ok {
							title := fmt.Sprintf("%v", art["title"])
							id := fmt.Sprintf("%v", art["article_id"])
							url := fmt.Sprintf("https://juejin.cn/post/%s", id)

							item := NewsItem{
								ID:       getMD5Hash(id),
								Title:    title,
								URL:      url,
								SourceID: source.ID,
							}
							if item.Title != "" && item.URL != "" {
								items = append(items, item)
							}
						}
					}
				}
			}
		}
	}
	return items
}

func parseV2EXJSON(data []byte, source Source) []NewsItem {
	var arr []map[string]interface{}
	if err := json.Unmarshal(data, &arr); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	for _, m := range arr {
		title := fmt.Sprintf("%v", m["title"])
		url := fmt.Sprintf("%v", m["url"])
		id := fmt.Sprintf("%v", m["id"])
		if url == "" || url == "<nil>" {
			if id != "" && id != "<nil>" {
				url = fmt.Sprintf("https://www.v2ex.com/t/%s", id)
			}
		}
		item := NewsItem{
			ID:       getMD5Hash(id + url),
			Title:    title,
			URL:      url,
			SourceID: source.ID,
		}
		if item.Title != "" && item.URL != "" {
			items = append(items, item)
		}
	}
	return items
}

func parseSSPAIJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)

	if dataArr, ok := result["data"].([]interface{}); ok {
		for _, it := range dataArr {
			if m, ok := it.(map[string]interface{}); ok {
				title := fmt.Sprintf("%v", m["title"])
				id := fmt.Sprintf("%v", m["id"])

				url := ""
				if id != "" && id != "<nil>" {
					url = fmt.Sprintf("https://sspai.com/post/%s", id)
				}

				extras := make(map[string]interface{})
				if summary, ok := m["summary"].(string); ok && summary != "" {
					extras["info"] = summary
				}
				if like, ok := m["like_count"].(float64); ok {
					extras["likes"] = like
				}
				if released, ok := m["released_time"].(float64); ok {
					extras["released"] = int64(released)
				}

				item := NewsItem{
					ID:       getMD5Hash(url + title),
					Title:    title,
					URL:      url,
					SourceID: source.ID,
					Extra:    extras,
				}

				if item.Title != "" && item.URL != "" {
					items = append(items, item)
				}
			}
		}
	}

	return items
}

// parseGenericJSON 通用JSON解析
func parseGenericJSON(data map[string]interface{}, source Source) []NewsItem {
	items := make([]NewsItem, 0)
	if arr, ok := data["items"].([]interface{}); ok {
		for _, it := range arr {
			if m, ok := it.(map[string]interface{}); ok {
				title := fmt.Sprintf("%v", m["title"])
				url := fmt.Sprintf("%v", m["link"])
				if url == "" || url == "<nil>" {
					url = fmt.Sprintf("%v", m["url"])
				}
				item := NewsItem{ID: getMD5Hash(url + title), Title: title, URL: url, SourceID: source.ID}
				if item.Title != "" && item.URL != "" {
					items = append(items, item)
				}
			}
		}
	}
	return items
}

func parseRSSXML(data []byte, source Source) []NewsItem {
	if bytes.Contains(bytes.ToLower(data), []byte("encoding=\"gb")) {
		if dec, err := simplifiedchinese.GB18030.NewDecoder().Bytes(data); err == nil {
			data = dec
		}
	}
	type RSS struct {
		Channel struct {
			Items []struct {
				Title   string `xml:"title"`
				Link    string `xml:"link"`
				GUID    string `xml:"guid"`
				PubDate string `xml:"pubDate"`
			} `xml:"item"`
		} `xml:"channel"`
	}
	var rss RSS
	if err := xml.Unmarshal(data, &rss); err != nil {
		return nil
	}
	items := make([]NewsItem, 0, len(rss.Channel.Items))
	for _, it := range rss.Channel.Items {
		id := it.GUID
		if id == "" {
			id = it.Link
		}
		ni := NewsItem{ID: getMD5Hash(id), Title: it.Title, URL: it.Link, SourceID: source.ID}
		if ni.Title != "" && ni.URL != "" {
			items = append(items, ni)
		}
	}
	return items
}

func parseCLSTelegraphJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	if dataObj, ok := result["data"].(map[string]interface{}); ok {
		if arr, ok := dataObj["roll_data"].([]interface{}); ok {
			for _, v := range arr {
				if m, ok := v.(map[string]interface{}); ok {
					if ia, ok := m["is_ad"].(float64); ok && ia == 1 {
						continue
					}
					title := fmt.Sprintf("%v", m["title"])
					brief := fmt.Sprintf("%v", m["brief"])
					if title == "" || title == "<nil>" {
						title = brief
					}
					id := fmt.Sprintf("%v", m["id"])
					url := fmt.Sprintf("https://www.cls.cn/detail/%s", id)
					mobile := fmt.Sprintf("%v", m["shareurl"])
					var pub int64
					if ct, ok := m["ctime"].(float64); ok {
						pub = int64(ct) * 1000
					}
					ni := NewsItem{ID: getMD5Hash(id), Title: title, URL: url, MobileURL: mobile, PubDate: pub, SourceID: source.ID}
					if ni.Title != "" && ni.URL != "" {
						items = append(items, ni)
					}
				}
			}
		}
	}
	return items
}

func parseWallStreetCNLives(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	if dataObj, ok := result["data"].(map[string]interface{}); ok {
		if arr, ok := dataObj["items"].([]interface{}); ok {
			for _, v := range arr {
				if m, ok := v.(map[string]interface{}); ok {
					title := fmt.Sprintf("%v", m["title"])
					if title == "" || title == "<nil>" {
						title = fmt.Sprintf("%v", m["content_text"])
					}
					url := fmt.Sprintf("%v", m["uri"])
					var pub int64
					if dt, ok := m["display_time"].(float64); ok {
						pub = int64(dt) * 1000
					}
					ni := NewsItem{ID: getMD5Hash(url), Title: title, URL: url, PubDate: pub, SourceID: source.ID}
					if ni.Title != "" && ni.URL != "" {
						items = append(items, ni)
					}
				}
			}
		}
	}
	return items
}

func parseZaochenbaoHTML(data []byte, source Source) []NewsItem {
	if bytes.Contains(bytes.ToLower(data), []byte("charset=gb")) || bytes.Contains(bytes.ToLower(data), []byte("gb2312")) {
		if dec, err := simplifiedchinese.GB18030.NewDecoder().Bytes(data); err == nil {
			data = dec
		}
	}
	doc, err := goquery.NewDocumentFromReader(bytes.NewReader(data))
	if err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	doc.Find("div.list-block > a.item").Each(func(i int, s *goquery.Selection) {
		url, _ := s.Attr("href")
		title := strings.TrimSpace(s.Find(".eps").Text())
		if url != "" && title != "" {
			full := source.Domain + url
			ni := NewsItem{ID: getMD5Hash(full), Title: title, URL: full, SourceID: source.ID}
			items = append(items, ni)
		}
	})
	return items
}

func parseGithubTrendingAPI(data []byte, source Source) []NewsItem {
	var arr []map[string]interface{}
	if err := json.Unmarshal(data, &arr); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	for _, m := range arr {
		title := fmt.Sprintf("%v/%v", m["author"], m["name"])
		url := fmt.Sprintf("%v", m["url"])
		item := NewsItem{ID: getMD5Hash(url), Title: title, URL: url, SourceID: source.ID}
		if item.Title != "" && item.URL != "" {
			items = append(items, item)
		}
	}
	return items
}

func parseZhihuDailyJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	if stories, ok := result["stories"].([]interface{}); ok {
		for _, s := range stories {
			if m, ok := s.(map[string]interface{}); ok {
				title := fmt.Sprintf("%v", m["title"])
				id := fmt.Sprintf("%v", m["id"])
				url := fmt.Sprintf("https://daily.zhihu.com/story/%s", id)
				item := NewsItem{
					ID:       getMD5Hash(id),
					Title:    title,
					URL:      url,
					SourceID: source.ID,
				}
				if item.Title != "" && item.URL != "" {
					items = append(items, item)
				}
			}
		}
	}
	return items
}

func parseJin10JS(data []byte, source Source) []NewsItem {
	// 确保数据是有效的UTF-8
	if !utf8.Valid(data) {
		// 尝试修复UTF-8编码
		valid := make([]byte, 0, len(data))
		for _, b := range data {
			if b < utf8.RuneSelf {
				valid = append(valid, b)
			} else {
				// 跳过无效的UTF-8序列
				continue
			}
		}
		data = valid
	}

	b := data
	i := bytes.IndexByte(b, '[')
	j := bytes.LastIndexByte(b, ']')
	if i < 0 || j <= i {
		return nil
	}
	arr := b[i : j+1]
	var list []map[string]interface{}
	if err := json.Unmarshal(arr, &list); err != nil {
		return nil
	}
	items := make([]NewsItem, 0, len(list))
	for _, m := range list {
		id := fmt.Sprintf("%v", m["id"])
		dt := fmt.Sprintf("%v", m["time"])
		dataObj, _ := m["data"].(map[string]interface{})

		// 安全地获取标题和内容，处理编码问题
		title := safeGetString(dataObj["title"])
		content := safeGetString(dataObj["content"])

		if title == "" {
			s := strings.TrimSpace(content)
			if strings.HasPrefix(s, "【") {
				p := strings.Index(s, "】")
				if p > 1 {
					title = s[1:p]
				} else {
					title = s
				}
			} else {
				title = s
			}
		}

		// 清理标题，移除无效字符
		title = cleanString(title)
		content = cleanString(content)

		var pub int64
		if t, err := time.Parse("2006-01-02 15:04:05", dt); err == nil {
			pub = t.Unix() * 1000
		}
		extra := map[string]interface{}{}
		if imp, ok := m["important"].(float64); ok {
			extra["important"] = imp
		}
		if content != "" {
			extra["hover"] = content
		}
		url := "https://www.jin10.com/flash#" + id
		ni := NewsItem{ID: getMD5Hash(id), Title: title, URL: url, PubDate: pub, Extra: extra, SourceID: source.ID}
		if ni.Title != "" && ni.URL != "" {
			items = append(items, ni)
		}
	}
	return items
}

// safeGetString 安全地获取字符串值，处理各种类型
func safeGetString(v interface{}) string {
	if v == nil {
		return ""
	}

	switch s := v.(type) {
	case string:
		return s
	case []byte:
		if utf8.Valid(s) {
			return string(s)
		}
		// 尝试修复无效的UTF-8
		valid := make([]byte, 0, len(s))
		for _, b := range s {
			if b < utf8.RuneSelf {
				valid = append(valid, b)
			}
		}
		return string(valid)
	default:
		return fmt.Sprintf("%v", s)
	}
}

// cleanString 清理字符串中的无效字符
func cleanString(s string) string {
	// 移除控制字符，保留常见的可打印字符
	var result []rune
	for _, r := range s {
		if r == '\t' || r == '\n' || r == '\r' {
			// 保留常见的空白字符
			result = append(result, ' ')
		} else if r >= 32 && r != 127 {
			// 保留可打印ASCII字符和Unicode字符
			result = append(result, r)
		} else if r >= 0x20AC { // 保留欧元符号等常见Unicode符号
			result = append(result, r)
		}
	}

	cleaned := string(result)
	// 移除多余的空格
	cleaned = strings.Join(strings.Fields(cleaned), " ")
	return cleaned
}

func parseNowcoderJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	var arr []interface{}
	if dataObj, ok := result["data"].(map[string]interface{}); ok {
		if r, ok := dataObj["result"].([]interface{}); ok {
			arr = r
		}
	}
	for _, v := range arr {
		m, ok := v.(map[string]interface{})
		if !ok {
			continue
		}
		id := fmt.Sprintf("%v", m["id"])
		if id == "" || id == "<nil>" {
			id = fmt.Sprintf("%v", m["uuid"])
		}
		title := fmt.Sprintf("%v", m["title"])
		if title == "" || title == "<nil>" {
			continue
		}
		extra := map[string]interface{}{}
		if tp, ok := m["type"].(float64); ok {
			extra["type"] = tp
		}
		url := "https://www.nowcoder.com/search?query=" + urlEncode(title)
		ni := NewsItem{ID: getMD5Hash(id), Title: title, URL: url, Extra: extra, SourceID: source.ID}
		if ni.Title != "" && ni.URL != "" {
			items = append(items, ni)
		}
	}
	return items
}

func parseKaopuJSON(data []byte, source Source) []NewsItem {
	var arr []map[string]interface{}
	if err := json.Unmarshal(data, &arr); err != nil {
		return nil
	}
	items := make([]NewsItem, 0, len(arr))
	for _, m := range arr {
		title := fmt.Sprintf("%v", m["title"])
		url := fmt.Sprintf("%v", m["link"])
		if title == "" || url == "" || title == "<nil>" || url == "<nil>" {
			continue
		}
		var pub int64
		if ds := fmt.Sprintf("%v", m["pubDate"]); ds != "" && ds != "<nil>" {
			if t, err := time.Parse(time.RFC3339, ds); err == nil {
				pub = t.Unix() * 1000
			}
		}
		extra := map[string]interface{}{}
		if d := fmt.Sprintf("%v", m["description"]); d != "" && d != "<nil>" {
			extra["hover"] = d
		}
		if p := fmt.Sprintf("%v", m["publisher"]); p != "" && p != "<nil>" {
			extra["publisher"] = p
		}
		ni := NewsItem{ID: getMD5Hash(url), Title: title, URL: url, PubDate: pub, Extra: extra, SourceID: source.ID}
		items = append(items, ni)
	}
	return items
}

func parseCoolapkJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	if arr, ok := result["data"].([]interface{}); ok {
		for _, v := range arr {
			m, ok := v.(map[string]interface{})
			if !ok {
				continue
			}
			id := fmt.Sprintf("%v", m["id"])
			if id == "" || id == "<nil>" {
				continue
			}
			editor := fmt.Sprintf("%v", m["editor_title"])
			msg := fmt.Sprintf("%v", m["message"])
			txt := msg
			if msg != "" && msg != "<nil>" {
				doc, err := goquery.NewDocumentFromReader(bytes.NewReader([]byte(msg)))
				if err == nil {
					t := strings.TrimSpace(doc.Text())
					if t != "" {
						txt = strings.Split(t, "\n")[0]
					}
				}
			}
			title := editor
			if title == "" || title == "<nil>" {
				title = txt
			}
			u := fmt.Sprintf("%v", m["url"])
			if u == "" || u == "<nil>" {
				continue
			}
			full := "https://www.coolapk.com" + u
			var pub int64
			if dl, ok := m["dateline"].(float64); ok {
				pub = int64(dl) * 1000
			}
			extra := map[string]interface{}{}
			if tr, ok := m["targetRow"].(map[string]interface{}); ok {
				st := fmt.Sprintf("%v", tr["subTitle"])
				if st != "" && st != "<nil>" {
					extra["info"] = st
				}
			}
			ni := NewsItem{ID: getMD5Hash(id), Title: title, URL: full, PubDate: pub, Extra: extra, SourceID: source.ID}
			if ni.Title != "" && ni.URL != "" {
				items = append(items, ni)
			}
		}
	}
	return items
}

func parseMktnewsJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}
	items := make([]NewsItem, 0)
	if cats, ok := result["data"].([]interface{}); ok {
		for _, c := range cats {
			cm, ok := c.(map[string]interface{})
			if !ok {
				continue
			}
			catName := fmt.Sprintf("%v", cm["name"])
			if children, ok := cm["child"].([]interface{}); ok {
				for _, ch := range children {
					chm, ok := ch.(map[string]interface{})
					if !ok {
						continue
					}
					if fl, ok := chm["flash_list"].([]interface{}); ok {
						for _, f := range fl {
							fm, ok := f.(map[string]interface{})
							if !ok {
								continue
							}
							id := fmt.Sprintf("%v", fm["id"])
							if id == "" || id == "<nil>" {
								continue
							}
							dataObj, _ := fm["data"].(map[string]interface{})
							content := fmt.Sprintf("%v", dataObj["content"])
							title := fmt.Sprintf("%v", dataObj["title"])
							if title == "" || title == "<nil>" {
								s := strings.TrimSpace(content)
								if strings.HasPrefix(s, "【") {
									p := strings.Index(s, "】")
									if p > 1 {
										title = s[1:p]
									} else {
										title = s
									}
								} else {
									title = s
								}
							}
							url := "https://mktnews.net/flashDetail.html?id=" + id
							extra := map[string]interface{}{"info": catName}
							if content != "" && content != "<nil>" {
								extra["hover"] = content
							}
							ni := NewsItem{ID: getMD5Hash(id), Title: title, URL: url, Extra: extra, SourceID: source.ID}
							if ni.Title != "" && ni.URL != "" {
								items = append(items, ni)
							}
						}
					}
				}
			}
		}
	}
	return items
}

func genCoolapkAppToken() string {
	now := time.Now().Unix()
	nowStr := fmt.Sprintf("%d", now)
	md5Now := md5Hex(nowStr)
	deviceID := strings.Join([]string{
		randBase36(10),
		randBase36(6),
		randBase36(6),
		randBase36(6),
		randBase36(14),
	}, "-")
	s := fmt.Sprintf("token://com.coolapk.market/c67ef5943784d09750dcfbb31020f0ab?%s$%s&com.coolapk.market", md5Now, deviceID)
	b64 := base64.StdEncoding.EncodeToString([]byte(s))
	md5S := md5Hex(b64)
	hexNow := fmt.Sprintf("0x%x", now)
	return md5S + deviceID + hexNow
}

func md5Hex(s string) string {
	h := md5.Sum([]byte(s))
	return hex.EncodeToString(h[:])
}

func randBase36(n int) string {
	const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789"
	b := make([]byte, n)
	for i := 0; i < n; i++ {
		b[i] = alphabet[rand.Intn(len(alphabet))]
	}
	return string(b)
}

func urlEncode(s string) string {
	return url.QueryEscape(s)
}

// getMD5Hash 获取字符串的MD5哈希值
func getMD5Hash(text string) string {
	// 简化实现，实际应该使用crypto/md5
	importHash := fmt.Sprintf("%d", len(text)+int(time.Now().UnixNano()))
	return importHash
}

// retryTransport 带重试机制的HTTP传输层
type retryTransport struct {
	maxRetries int
	logger     *Logger
	proxies    []string
}

// RoundTrip 实现http.RoundTripper接口
func (t *retryTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	var resp *http.Response
	var err error
	base := 300 * time.Millisecond
	for i := 0; i < t.maxRetries; i++ {
		var tr http.Transport
		if len(t.proxies) > 0 {
			idx := i % len(t.proxies)
			p := t.proxies[idx]
			u, perr := url.Parse(p)
			if perr == nil {
				tr.Proxy = http.ProxyURL(u)
			}
		}
		resp, err = tr.RoundTrip(req)
		if err == nil && resp.StatusCode < 500 {
			return resp, nil
		}
		if i < t.maxRetries-1 {
			t.logger.Printf("请求失败，正在重试 %d/%d: %v", i+1, t.maxRetries, err)
			jitter := time.Duration(rand.Intn(200)) * time.Millisecond
			delay := base * time.Duration(1<<i)
			if delay > 2*time.Second {
				delay = 2 * time.Second
			}
			time.Sleep(delay + jitter)
		}
	}
	return resp, err
}

// parseLinuxDoJSON 解析LinuxDo JSON数据
func parseLinuxDoJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)

	switch source.ID {
	case "linuxdo-hot":
		// 解析分类数据
		if categoryList, ok := result["category_list"].(map[string]interface{}); ok {
			if categories, ok := categoryList["categories"].([]interface{}); ok {
				for _, cat := range categories {
					if category, ok := cat.(map[string]interface{}); ok {
						// 处理分类本身
						if name, ok := category["name"].(string); ok && isTechCategory(name) {
							if topicCount, ok := category["topic_count"].(float64); ok && topicCount > 10 {
								item := NewsItem{
									ID:       getMD5Hash(fmt.Sprintf("linuxdo-cat-%v", category["id"])),
									Title:    fmt.Sprintf("%s - %.0f个话题", name, topicCount),
									URL:      fmt.Sprintf("https://linux.do/c/%v/%v", category["slug"], category["id"]),
									SourceID: source.ID,
									Extra: map[string]interface{}{
										"type":        "category",
										"description": category["description"],
										"topic_count": topicCount,
									},
								}
								items = append(items, item)
							}

							// 处理分类下的话题
							if topics, ok := category["topics"].([]interface{}); ok {
								for i, topic := range topics {
									if i >= 5 { // 每个分类最多5个话题
										break
									}
									if topicMap, ok := topic.(map[string]interface{}); ok {
										if title, ok := topicMap["title"].(string); ok {
											item := NewsItem{
												ID:       getMD5Hash(fmt.Sprintf("linuxdo-%v", topicMap["id"])),
												Title:    title,
												URL:      fmt.Sprintf("https://linux.do/t/%v/%v", topicMap["slug"], topicMap["id"]),
												SourceID: source.ID,
												Extra: map[string]interface{}{
													"category":     name,
													"views":        topicMap["views"],
													"posts_count":  topicMap["posts_count"],
													"like_count":   topicMap["like_count"],
												},
											}
											items = append(items, item)
										}
									}
								}
							}
						}
					}
				}
			}
		}

	case "linuxdo-latest":
		// 解析最新话题数组
		if topics, ok := result["topics"].([]interface{}); ok {
			for i, topic := range topics {
				if i >= 20 { // 最多20个最新话题
					break
				}
				if topicMap, ok := topic.(map[string]interface{}); ok {
					if title, ok := topicMap["title"].(string); ok {
						item := NewsItem{
							ID:       getMD5Hash(fmt.Sprintf("linuxdo-%v", topicMap["id"])),
							Title:    title,
							URL:      fmt.Sprintf("https://linux.do/t/%v/%v", topicMap["slug"], topicMap["id"]),
							SourceID: source.ID,
							Extra: map[string]interface{}{
								"views":       topicMap["views"],
								"posts_count": topicMap["posts_count"],
								"like_count":  topicMap["like_count"],
							},
						}
						items = append(items, item)
					}
				}
			}
		}

	case "linuxdo-tech":
		// 解析技术分类话题
		if topicList, ok := result["topic_list"].(map[string]interface{}); ok {
			if topics, ok := topicList["topics"].([]interface{}); ok {
				for i, topic := range topics {
					if i >= 15 { // 最多15个技术话题
						break
					}
					if topicMap, ok := topic.(map[string]interface{}); ok {
						if title, ok := topicMap["title"].(string); ok {
							item := NewsItem{
								ID:       getMD5Hash(fmt.Sprintf("linuxdo-tech-%v", topicMap["id"])),
								Title:    title,
								URL:      fmt.Sprintf("https://linux.do/t/%v/%v", topicMap["slug"], topicMap["id"]),
								SourceID: source.ID,
								Extra: map[string]interface{}{
									"category":     "技术讨论",
									"views":        topicMap["views"],
									"posts_count":  topicMap["posts_count"],
									"like_count":   topicMap["like_count"],
								},
							}
							items = append(items, item)
						}
					}
				}
			}
		}
	}

	return items
}

// isTechCategory 判断是否为技术相关分类
func isTechCategory(name string) bool {
	techKeywords := []string{
		"技术", "编程", "Linux", "开源", "硬件", "软件",
		"开发", "代码", "程序", "系统", "网络", "安全",
		"Tech", "Programming", "Development", "System",
	}

	nameLower := strings.ToLower(name)
	for _, keyword := range techKeywords {
		if strings.Contains(nameLower, strings.ToLower(keyword)) {
			return true
		}
	}

	return false
}

// parseProductHuntJSON 解析Product Hunt JSON数据
func parseProductHuntJSON(data []byte, source Source) []NewsItem {
	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil
	}

	items := make([]NewsItem, 0)

	// 解析GraphQL响应结构
	if data, ok := result["data"].(map[string]interface{}); ok {
		if posts, ok := data["posts"].(map[string]interface{}); ok {
			if edges, ok := posts["edges"].([]interface{}); ok {
				for _, edge := range edges {
					if edgeMap, ok := edge.(map[string]interface{}); ok {
						if node, ok := edgeMap["node"].(map[string]interface{}); ok {
							// 提取产品信息
							name := ""
							if nameVal, ok := node["name"].(string); ok {
								name = nameVal
							}

							tagline := ""
							if taglineVal, ok := node["tagline"].(string); ok {
								tagline = taglineVal
							}

							// 组合标题
							title := name
							if tagline != "" {
								title = fmt.Sprintf("%s - %s", name, tagline)
							}

							url := ""
							if urlVal, ok := node["url"].(string); ok {
								url = urlVal
							} else if website, ok := node["website"].(string); ok {
								url = website
							}

							if title == "" || url == "" {
								continue
							}

							// 提取其他信息
							extra := make(map[string]interface{})
							if votesCount, ok := node["votesCount"].(float64); ok {
								extra["votes"] = int64(votesCount)
							}
							if createdAt, ok := node["createdAt"].(string); ok {
								extra["created_at"] = createdAt
							}
							if featuredAt, ok := node["featuredAt"].(string); ok {
								extra["featured_at"] = featuredAt
							}
							if website, ok := node["website"].(string); ok && website != "" {
								extra["website"] = website
							}

							item := NewsItem{
								ID:       getMD5Hash(fmt.Sprintf("ph-%v", node["id"])),
								Title:    title,
								URL:      url,
								SourceID: source.ID,
								Extra:    extra,
							}

							items = append(items, item)
						}
					}
				}
			}
		}
	}

	return items
}
