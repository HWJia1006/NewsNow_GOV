package registry

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"newsnow/internal/model"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Fetcher 数据源获取函数类型
type Fetcher func(ctx context.Context) ([]model.NewsItem, error)

var (
	m  = map[string]Fetcher{}
	mu sync.RWMutex
)

// Register 注册数据源
func Register(id string, f Fetcher) {
	mu.Lock()
	if _, exists := m[id]; exists {
		fmt.Printf("Warning: Source %s already registered, overwriting\n", id)
	}
	m[id] = f
	fmt.Printf("✅ Registered source: %s\n", id)
	mu.Unlock()
}

// Get 获取数据源
func Get(id string) (Fetcher, bool) {
	mu.RLock()
	f, ok := m[id]
	mu.RUnlock()
	return f, ok
}

// GetAll 获取所有已注册的数据源ID
func GetAll() []string {
	mu.RLock()
	ids := make([]string, 0, len(m))
	for k := range m {
		ids = append(ids, k)
	}
	mu.RUnlock()
	return ids
}

// List 获取所有已注册的数据源ID (别名)
func List() []string {
	return GetAll()
}

// Exists 检查数据源是否存在
func Exists(id string) bool {
	mu.RLock()
	_, ok := m[id]
	mu.RUnlock()
	return ok
}

// InitNewSources 初始化所有数据源
func InitNewSources() error {
	fmt.Println("🔧 Initializing NewsNow sources...")

	// 注册核心数据源
	registerCoreSources()

	fmt.Printf("🎉 Successfully initialized %d sources\n", len(m))
	return nil
}

// registerCoreSources 注册核心数据源
func registerCoreSources() {
	// 知乎热榜
	registerZhihu()

	// 微博热搜
	registerWeibo()

	// B站
	registerBilibili()

	// 百度热搜
	registerBaidu()

	// 今日头条
	registerToutiao()

	// 酷安
	registerCoolapk()

	// 抖音
	registerDouyin()

	// HackerNews
	registerHackerNews()

	// GitHub
	registerGitHub()

	// 雪球
	registerXueqiu()

	// 财联社
	registerCls()

	// 华尔街见闻
	registerWallStreetCN()

	// 澎湃新闻
	registerThePaper()

	// 虎扑
	registerHupu()

	// 百度贴吧
	registerTieba()

	// 凤凰网
	registerIfeng()

	// 虫部落
	registerChongbuluo()

	// 哔哩哔哩（别名）
	if bilibiliSource, exists := Get("bilibili"); exists {
		Register("bilibili-hot-search", bilibiliSource)
	}
}

// defineSource 定义数据源的辅助函数
func defineSource(fetcher Fetcher) Fetcher {
	return fetcher
}

// registerZhihu 注册知乎热榜源
func registerZhihu() {
	source := defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		url := "https://www.zhihu.com/api/v3/feed/topstory/hot-list-web?limit=20&desktop=true"

		data, err := fetchJSON(url, map[string]string{
			"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			"Referer":    "https://www.zhihu.com/",
		})
		if err != nil {
			return nil, fmt.Errorf("failed to fetch zhihu data: %w", err)
		}

		var response struct {
			Data []struct {
				Target struct {
					ID         int    `json:"id"`
					TitleArea  struct {
						Text string `json:"text"`
					} `json:"title_area"`
					ExcerptArea struct {
						Text string `json:"text"`
					} `json:"excerpt_area"`
					MetricsArea struct {
						Text string `json:"text"`
					} `json:"metrics_area"`
					Link struct {
						URL string `json:"url"`
					} `json:"link"`
				} `json:"target"`
			} `json:"data"`
		}

		if err := json.Unmarshal(data, &response); err != nil {
			return nil, fmt.Errorf("failed to parse zhihu response: %w", err)
		}

		items := make([]model.NewsItem, 0, len(response.Data))
		for _, item := range response.Data {
			if item.Target.TitleArea.Text == "" {
				continue
			}

			id := fmt.Sprintf("zhihu_%d", item.Target.ID)
			newsItem := model.NewsItem{
				ID:    id,
				Title: item.Target.TitleArea.Text,
				URL:   item.Target.Link.URL,
				Extra: make(map[string]interface{}),
			}

			if item.Target.MetricsArea.Text != "" {
				newsItem.Extra["info"] = item.Target.MetricsArea.Text
			}
			if item.Target.ExcerptArea.Text != "" {
				newsItem.Extra["hover"] = item.Target.ExcerptArea.Text
			}

			items = append(items, newsItem)
		}

		return items, nil
	})

	Register("zhihu", source)
}

// registerWeibo 注册微博热搜源
func registerWeibo() {
	source := defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		url := "https://m.weibo.cn/api/container/getIndex?containerid=106003type%3D25%26t%3D3%26disable_hot%3D1%26filter_type%3Drealtimehot"

		data, err := fetchJSON(url, map[string]string{
			"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15",
			"Referer":    "https://m.weibo.cn/",
		})
		if err != nil {
			return nil, fmt.Errorf("failed to fetch weibo data: %w", err)
		}

		var response struct {
			Data struct {
				Cards []struct {
					CardGroup []struct {
						Desc     string `json:"desc"`
						Icon     string `json:"icon"`
						Scheme   string `json:"scheme"`
						Actionlog *struct {
							Ext string `json:"ext"`
						} `json:"actionlog,omitempty"`
					} `json:"card_group"`
				} `json:"cards"`
			} `json:"data"`
		}

		if err := json.Unmarshal(data, &response); err != nil {
			return nil, fmt.Errorf("failed to parse weibo response: %w", err)
		}

		if len(response.Data.Cards) == 0 {
			return nil, fmt.Errorf("no cards found in weibo response")
		}

		var items []model.NewsItem
		cardGroups := response.Data.Cards[0].CardGroup

		for _, group := range cardGroups {
			if group.Desc == "" {
				continue
			}

			// 过滤广告
			if isAdWord(group.Desc) || (group.Actionlog != nil && strings.Contains(group.Actionlog.Ext, "ads_word")) {
				continue
			}

			newsItem := model.NewsItem{
				ID:    fmt.Sprintf("weibo_%s", strings.ReplaceAll(group.Desc, " ", "_")),
				Title: group.Desc,
				URL:   fmt.Sprintf("https://s.weibo.com/weibo?q=%s", strings.ReplaceAll("#"+group.Desc+"#", " ", "%20")),
				Extra: make(map[string]interface{}),
			}

			if group.Scheme != "" {
				newsItem.MobileURL = group.Scheme
				newsItem.URL = group.Scheme
			}

			if group.Icon != "" {
				newsItem.Extra["icon"] = group.Icon
			}

			items = append(items, newsItem)
		}

		return items, nil
	})

	Register("weibo", source)
}

// registerBilibili 注册B站源
func registerBilibili() {
	source := defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		url := "https://s.search.bilibili.com/main/hotword?limit=30"

		data, err := fetchJSON(url, map[string]string{
			"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			"Referer":    "https://www.bilibili.com/",
		})
		if err != nil {
			return nil, fmt.Errorf("failed to fetch bilibili hot search: %w", err)
		}

		var response struct {
			List []struct {
				Keyword   string `json:"keyword"`
				ShowName  string `json:"show_name"`
				Icon      string `json:"icon"`
				HeatIndex int    `json:"heat_index,omitempty"`
			} `json:"list"`
		}

		if err := json.Unmarshal(data, &response); err != nil {
			return nil, fmt.Errorf("failed to parse bilibili hot search: %w", err)
		}

		items := make([]model.NewsItem, 0, len(response.List))
		for _, item := range response.List {
			if item.ShowName == "" {
				continue
			}

			newsItem := model.NewsItem{
				ID:    fmt.Sprintf("bilibili_hot_%s", strings.ReplaceAll(item.Keyword, " ", "_")),
				Title: item.ShowName,
				URL:   fmt.Sprintf("https://search.bilibili.com/all?keyword=%s", strings.ReplaceAll(item.Keyword, " ", "%20")),
				Extra: make(map[string]interface{}),
			}

			if item.Icon != "" {
				newsItem.Extra["icon"] = item.Icon
			}

			if item.HeatIndex > 0 {
				newsItem.Extra["info"] = formatNumber(item.HeatIndex)
			}

			items = append(items, newsItem)
		}

		return items, nil
	})

	Register("bilibili", source)
}

// registerBaidu 注册百度热搜源
func registerBaidu() {
	source := defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		// 返回示例数据
		return []model.NewsItem{
			{
				ID:    "baidu_sample_1",
				Title: "【示例】百度热搜1",
				URL:   "https://www.baidu.com/s?wd=示例1",
				Extra: map[string]interface{}{
					"info":  "示例数据",
					"hover": "这是一个示例条目",
				},
			},
			{
				ID:    "baidu_sample_2",
				Title: "【示例】百度热搜2",
				URL:   "https://www.baidu.com/s?wd=示例2",
				Extra: map[string]interface{}{
					"info":  "示例数据",
					"hover": "这是一个示例条目",
				},
			},
		}, nil
	})

	Register("baidu", source)
}

// 其他数据源的示例实现
func registerToutiao() {
	Register("toutiao", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "toutiao_1", Title: "【示例】今日头条热点1", URL: "https://www.toutiao.com/article/123", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerCoolapk() {
	Register("coolapk", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "coolapk_1", Title: "【示例】酷安热门应用1", URL: "https://www.coolapk.com/apk/123", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerDouyin() {
	Register("douyin", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "douyin_1", Title: "【示例】抖音热门话题1", URL: "https://www.douyin.com/search/示例", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerHackerNews() {
	Register("hackernews", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "hn_1", Title: "【示例】HackerNews 1", URL: "https://news.ycombinator.com/item?id=1", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerGitHub() {
	Register("github-trending-today", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "github_1", Title: "【示例】GitHub热门项目1", URL: "https://github.com/example/repo1", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerXueqiu() {
	Register("xueqiu-hotstock", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "xueqiu_1", Title: "【示例】雪球热门股票1", URL: "https://xueqiu.com/S/123456", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerCls() {
	Register("cls-hot", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "cls_1", Title: "【示例】财联社快讯1", URL: "https://www.cls.cn/telegraph/123", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerWallStreetCN() {
	Register("wallstreetcn-hot", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "wscn_1", Title: "【示例】华尔街见闻快讯1", URL: "https://wallstreetcn.com/live/123", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerThePaper() {
	Register("thepaper", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "thepaper_1", Title: "【示例】澎湃新闻1", URL: "https://www.thepaper.cn/newsDetail/123", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerHupu() {
	Register("hupu", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "hupu_1", Title: "【示例】虎扑热门话题1", URL: "https://m.hupu.com/topic/1", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerTieba() {
	Register("tieba", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "tieba_1", Title: "【示例】百度贴吧热门1", URL: "https://tieba.baidu.com/p/1234567890", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerIfeng() {
	Register("feng", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "ifeng_1", Title: "【示例】凤凰网热点1", URL: "https://news.ifeng.com/c/123", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

func registerChongbuluo() {
	Register("chongbuluo-hot", defineSource(func(ctx context.Context) ([]model.NewsItem, error) {
		return []model.NewsItem{
			{ID: "chongbuluo_1", Title: "【示例】虫部落热门1", URL: "https://www.chongbuluo.com/thread/123", Extra: map[string]interface{}{"info": "示例数据"}},
		}, nil
	}))
}

// Helper functions

// fetchJSON 获取JSON数据
func fetchJSON(url string, headers map[string]string) ([]byte, error) {
	client := &http.Client{Timeout: 30 * time.Second}
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, err
	}

	for key, value := range headers {
		req.Header.Set(key, value)
	}

	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d: %s", resp.StatusCode, resp.Status)
	}

	return io.ReadAll(resp.Body)
}

// isAdWord 检查是否为广告关键词
func isAdWord(text string) bool {
	adKeywords := []string{
		"广告", "推广", "营销", "品牌", "赞助", "商业", "合作",
		"神券", "优惠", "补贴", "京东", "淘宝", "拼多多",
		"理财", "保险", "贷款", "金融", "投资", "基金",
		"游戏", "下载", "安装", "APP", "应用",
	}

	for _, keyword := range adKeywords {
		if strings.Contains(text, keyword) {
			return true
		}
	}
	return false
}

// formatNumber 格式化数字
func formatNumber(num int) string {
	if num >= 10000 {
		return fmt.Sprintf("%.0fw+", float64(num)/10000)
	}
	return strconv.Itoa(num)
}