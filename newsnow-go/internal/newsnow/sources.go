package newsnow

import (
	"encoding/json"
	"fmt"
	"os"
	"time"
)

// Source 数据源配置结构体
type Source struct {
	ID         string `yaml:"id" json:"id"`                   // 源ID
	Name       string `yaml:"name" json:"name"`               // 显示名称
	Domain     string `yaml:"domain" json:"domain"`           // 域名
	URLPattern string `yaml:"url_pattern" json:"url_pattern"` // URL模式或API端点

	// 选择器配置
	Selector       string            `yaml:"selector" json:"selector"`               // CSS选择器（HTML解析用）
	ItemSelector   string            `yaml:"item_selector" json:"item_selector"`     // 每个新闻项的选择器
	TitleSelector  string            `yaml:"title_selector" json:"title_selector"`   // 标题选择器
	LinkSelector   string            `yaml:"link_selector" json:"link_selector"`     // 链接选择器
	ExtraSelectors map[string]string `yaml:"extra_selectors" json:"extra_selectors"` // 额外字段选择器

	IsActive   bool   `yaml:"is_active" json:"is_active"`     // 是否激活
	Type       string `yaml:"type" json:"type"`               // 类型: api / html
	CrawlDelay int    `yaml:"crawl_delay" json:"crawl_delay"` // 爬取延迟(秒)
	LastCrawl  int64  `yaml:"last_crawl" json:"last_crawl"`   // 最后爬取时间

	// HTTP配置
	Method      string            `yaml:"method" json:"method"`             // 请求方法
	Headers     map[string]string `yaml:"headers" json:"headers"`           // 自定义请求头
	RequestBody string            `yaml:"request_body" json:"request_body"` // POST请求体
}

// LoadSources 从配置文件加载数据源
func LoadSources(configPath string) ([]Source, error) {
	data, err := os.ReadFile(configPath)
	if err != nil {
		return nil, fmt.Errorf("读取配置文件失败: %w", err)
	}

	var sources []Source
	if err := json.Unmarshal(data, &sources); err != nil {
		return nil, fmt.Errorf("解析JSON失败: %w", err)
	}

	return sources, nil
}

// SaveSources 保存数据源配置到文件
func SaveSources(sources []Source, configPath string) error {
	data, err := json.MarshalIndent(sources, "", "  ")
	if err != nil {
		return fmt.Errorf("序列化失败: %w", err)
	}

	if err := os.WriteFile(configPath, data, 0644); err != nil {
		return fmt.Errorf("写入文件失败: %w", err)
	}

	return nil
}

// GetDefaultSources 返回默认的30个数据源配置
func GetDefaultSources() []Source {
	return []Source{
		// 1. 知乎热榜 (API)
		{
			ID:         "zhihu",
			Name:       "知乎热榜",
			Domain:     "https://www.zhihu.com",
			URLPattern: "https://www.zhihu.com/api/v3/feed/topstory/hot-list-web?limit=30&desktop=true",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 2. 微博热搜 (API)
		{
			ID:         "weibo",
			Name:       "微博热搜",
			Domain:     "https://weibo.com",
			URLPattern: "https://weibo.com/ajax/side/hotSearch",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 2,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
				"Accept":     "application/json, text/plain, */*",
				"Referer":    "https://weibo.com/",
			},
		},
		// 3. V2EX (API)
		{
			ID:         "v2ex",
			Name:       "V2EX",
			Domain:     "https://www.v2ex.com",
			URLPattern: "https://www.v2ex.com/api/topics/hot.json",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 4. V2EX-Share
		{
			ID:         "v2ex-share",
			Name:       "V2EX 分享",
			Domain:     "https://www.v2ex.com",
			URLPattern: "https://www.v2ex.com/api/topics/show.json?node_name=share",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 5. 哔哩哔哩热搜 (API) - 更新为可用API
		{
			ID:         "bilibili",
			Name:       "哔哩哔哩热搜",
			Domain:     "https://www.bilibili.com",
			URLPattern: "https://api.bilibili.com/x/web-interface/search/square?limit=10",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Referer":    "https://www.bilibili.com/",
				"Accept":     "application/json, text/plain, */*",
			},
		},
		// 6. GitHub Trending (HTML)
		{
			ID:            "github",
			Name:          "GitHub Trending",
			Domain:        "https://github.com",
			URLPattern:    "https://github.com/trending?spoken_language_code=",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    5,
			Method:        "GET",
			Selector:      "main",
			ItemSelector:  "article.Box-row",
			TitleSelector: "h2 a",
			LinkSelector:  "h2 a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 7. GitHub Trending Today
		{
			ID:            "github-trending-today",
			Name:          "GitHub 今日趋势",
			Domain:        "https://github.com",
			URLPattern:    "https://github.com/trending?since=daily",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    5,
			Method:        "GET",
			Selector:      "main",
			ItemSelector:  "article.Box-row",
			TitleSelector: "h2 a",
			LinkSelector:  "h2 a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 8. 少数派 (HTML)
		{
			ID:         "sspai",
			Name:       "少数派热榜",
			Domain:     "https://sspai.com",
			URLPattern: "https://sspai.com/api/v1/article/tag/page/get?limit=30&tag=热门文章",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/json",
			},
		},
		// 9. 掘金 (HTML)
		{
			ID:          "juejin",
			Name:        "稀土掘金热门",
			Domain:      "https://juejin.cn",
			URLPattern:  "https://api.juejin.cn/recommend_api/v1/article/recommend_all_feed",
			Type:        "api",
			IsActive:    true,
			CrawlDelay:  3,
			Method:      "POST",
			RequestBody: "{\"id_type\":2,\"client\":\"web\",\"limit\":30,\"cursor\":\"0\",\"sort_type\":200}",
			Headers: map[string]string{
				"User-Agent":   "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":       "application/json",
				"Content-Type": "application/json",
			},
		},
		// 10. Hacker News (HTML)
		{
			ID:         "hackernews",
			Name:       "Hacker News",
			Domain:     "https://news.ycombinator.com",
			URLPattern: "https://hn.algolia.com/api/v1/search?tags=front_page",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/json",
			},
		},
		// 11. 虎扑步行街 (HTML)
		{
			ID:            "hupu",
			Name:          "虎扑步行街热帖",
			Domain:        "https://bbs.hupu.com",
			URLPattern:    "https://bbs.hupu.com/all-gambia",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".list",
			ItemSelector:  "li",
			TitleSelector: "a.title",
			LinkSelector:  "a.title[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 12. IT之家 (HTML)
		{
			ID:            "ithome",
			Name:          "IT之家热榜",
			Domain:        "https://www.ithome.com",
			URLPattern:    "https://www.ithome.com",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".hot-list",
			ItemSelector:  "li",
			TitleSelector: "a",
			LinkSelector:  "a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 13. 百度热搜 (API)
		{
			ID:         "baidu",
			Name:       "百度热搜",
			Domain:     "https://www.baidu.com",
			URLPattern: "https://top.baidu.com/api/board?platform=wise&tab=realtime",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 14. 豆瓣热门电影 (HTML)
		{
			ID:            "douban",
			Name:          "豆瓣热门电影",
			Domain:        "https://www.douban.com",
			URLPattern:    "https://movie.douban.com/chart",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".indent",
			ItemSelector:  ".item",
			TitleSelector: ".pl2 a",
			LinkSelector:  ".pl2 a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 15. 澎湃新闻 (HTML)
		{
			ID:            "thepaper",
			Name:          "澎湃新闻热榜",
			Domain:        "https://www.thepaper.cn",
			URLPattern:    "https://www.thepaper.cn",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".hotnews",
			ItemSelector:  "li",
			TitleSelector: "a",
			LinkSelector:  "a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 16. 今日头条 (API) - 修复API端点
		{
			ID:         "toutiao",
			Name:       "今日头条热搜",
			Domain:     "https://www.toutiao.com",
			URLPattern: "https://www.toutiao.com/api/pc/realtime_news/",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Referer":    "https://www.toutiao.com/",
				"Accept":     "application/json, text/plain, */*",
				"X-Requested-With": "XMLHttpRequest",
			},
		},
		// 17. 币乎 (HTML)
		{
			ID:            "bihu",
			Name:          "币乎热文",
			Domain:        "https://bihu.com",
			URLPattern:    "https://bihu.com",
			Type:          "html",
			IsActive:      false, // 默认禁用
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".article-list",
			ItemSelector:  ".article-item",
			TitleSelector: "h3 a",
			LinkSelector:  "h3 a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 18. 塞尔维亚中文网 (HTML)
		{
			ID:            "cankaoxiaoxi",
			Name:          "参考消息",
			Domain:        "https://china.cankaoxiaoxi.com",
			URLPattern:    "https://china.cankaoxiaoxi.com",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".newsList",
			ItemSelector:  "li",
			TitleSelector: "a",
			LinkSelector:  "a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 19. Steam在线人数 (API)
		{
			ID:         "steam",
			Name:       "Steam在线人数",
			Domain:     "https://store.steampowered.com",
			URLPattern: "https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=570",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 5,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 20. 36氪 (HTML)
		{
			ID:            "36kr",
			Name:          "36氪",
			Domain:        "https://36kr.com",
			URLPattern:    "https://36kr.com/hot-list/catalog",
			Type:          "html",
			IsActive:      false, // Cloudflare保护默认禁用
			CrawlDelay:    5,
			Method:        "GET",
			Selector:      ".hotlist",
			ItemSelector:  ".hotlist-item",
			TitleSelector: "a.item-title",
			LinkSelector:  "a.item-title[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 21. solidot (HTML)
		{
			ID:            "solidot",
			Name:          "Solidot",
			Domain:        "https://solidot.org",
			URLPattern:    "https://solidot.org",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".bg_one",
			ItemSelector:  ".block_m",
			TitleSelector: "h2 a",
			LinkSelector:  "h2 a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 22. 财联社电报 (API)
		{
			ID:         "cls-telegraph",
			Name:       "财联社电报",
			Domain:     "https://www.cls.cn",
			URLPattern: "https://www.cls.cn/nodeapi/updateTelegraphList",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 2,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 23. 财联社热门
		{
			ID:            "cls-hot",
			Name:          "财联社热门",
			Domain:        "https://www.cls.cn",
			URLPattern:    "https://www.cls.cn",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".hot-list",
			ItemSelector:  "li",
			TitleSelector: "a",
			LinkSelector:  "a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 24. 雪球热门股票 (API) - 简化稳定端点
		{
			ID:         "xueqiu-hotstock",
			Name:       "雪球热门股票",
			Domain:     "https://xueqiu.com",
			URLPattern: "https://xueqiu.com/service/v5/stock/screener/quote/list?page=1&size=10&order_by=volume&order=desc",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Referer":    "https://xueqiu.com/",
			},
		},
		// 25. 豆瓣小组 (HTML)
		{
			ID:            "douban-group",
			Name:          "豆瓣小组热帖",
			Domain:        "https://www.douban.com",
			URLPattern:    "https://www.douban.com/group/explore",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".channel-group-rec",
			ItemSelector:  ".channel-item",
			TitleSelector: ".title a",
			LinkSelector:  ".title a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 26. 百度贴吧 (HTML)
		{
			ID:            "tieba",
			Name:          "百度贴吧热议",
			Domain:        "https://tieba.baidu.com",
			URLPattern:    "https://tieba.baidu.com/hottopic/browse/topicList",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".topic-top-list",
			ItemSelector:  "li",
			TitleSelector: ".topic-text a",
			LinkSelector:  ".topic-text a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 27. WallStreetCN快讯 (API)
		{
			ID:         "wallstreetcn-quick",
			Name:       "华尔街见闻快讯",
			Domain:     "https://wallstreetcn.com",
			URLPattern: "https://api-one.wallstcn.com/apiv1/content/lives?channel=global-channel&limit=30",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 2,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 28. 知乎日报 (API)
		{
			ID:         "zhihu-daily",
			Name:       "知乎日报",
			Domain:     "https://daily.zhihu.com",
			URLPattern: "https://news-at.zhihu.com/api/4/news/latest",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 5,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 29. 抖音热点 (API) - 启用，API可用
		{
			ID:         "douyin",
			Name:       "抖音热点",
			Domain:     "https://www.douyin.com",
			URLPattern: "https://www.douyin.com/aweme/v1/web/hot/search/list/",
			Type:       "api",
			IsActive:   true, // API现在可用
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Referer":    "https://www.douyin.com/",
				"Accept":     "application/json, text/plain, */*",
			},
		},
		// 30. 快手热榜 (API)
		{
			ID:            "kuaishou",
			Name:          "快手热榜",
			Domain:        "https://www.kuaishou.com",
			URLPattern:    "https://www.kuaishou.com/hot/",
			Type:          "html",
			IsActive:      false, // CF保护
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".list",
			ItemSelector:  "li",
			TitleSelector: "span",
			LinkSelector:  "a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		// 31. 联合早报（早晨报 实时）(HTML via API-Response parse)
		{
			ID:         "zaobao",
			Name:       "联合早报即时",
			Domain:     "https://www.zaochenbao.com",
			URLPattern: "https://www.zaochenbao.com/realtime/",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent":      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":          "text/html,application/xhtml+xml,application/xml",
				"Accept-Language": "zh-CN,zh;q=0.9",
				"Referer":         "https://www.zaochenbao.com/",
			},
		},
		// 32. 远景之家 Windows (RSS)
		{
			ID:         "pcbeta-windows",
			Name:       "远景之家 Windows",
			Domain:     "https://bbs.pcbeta.com",
			URLPattern: "https://bbs.pcbeta.com/forum.php?mod=rss&fid=521&auth=0",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/rss+xml",
			},
		},
		// 33. 远景之家 Windows11 (RSS)
		{
			ID:         "pcbeta-windows11",
			Name:       "远景之家 Windows11",
			Domain:     "https://bbs.pcbeta.com",
			URLPattern: "https://bbs.pcbeta.com/forum.php?mod=rss&fid=563&auth=0",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/rss+xml",
			},
		},
		// 34. 酷安今日热门 (API)
		{
			ID:         "coolapk",
			Name:       "酷安今日热门",
			Domain:     "https://api.coolapk.com",
			URLPattern: "https://api.coolapk.com/v6/page/dataList?url=%2Ffeed%2FstatList%3FcacheExpires%3D300%26statType%3Dday%26sortField%3Ddetailnum%26title%3D%E4%BB%8A%E6%97%A5%E7%83%AD%E9%97%A8",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 2,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent":       "Dalvik/2.1.0 (Linux; U; Android 10; Redmi K30 5G) +CoolMarket/11.0-2101202",
				"Accept":           "application/json",
				"X-Requested-With": "XMLHttpRequest",
				"X-App-Id":         "com.coolapk.market",
				"X-Sdk-Int":        "29",
				"X-Sdk-Locale":     "zh-CN",
				"X-App-Version":    "11.0",
				"X-Api-Version":    "11",
				"X-App-Code":       "2101202",
			},
		},
		// 35. MKTNews 快讯 (API)
		{
			ID:         "mktnews",
			Name:       "MKTNews 快讯",
			Domain:     "https://mktnews.net",
			URLPattern: "https://api.mktnews.net/api/flash/host",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 2,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/json",
			},
		},
		{
			ID:         "wallstreetcn",
			Name:       "华尔街见闻快讯",
			Domain:     "https://wallstreetcn.com",
			URLPattern: "https://api-one.wallstcn.com/apiv1/content/lives?channel=global-channel&limit=30",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 2,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		{
			ID:            "gelonghui",
			Name:          "格隆汇快讯",
			Domain:        "https://www.gelonghui.com",
			URLPattern:    "https://www.gelonghui.com/news/",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".article-content",
			ItemSelector:  ".article-content",
			TitleSelector: ".detail-right>a h2",
			LinkSelector:  ".detail-right>a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		{
			ID:         "fastbull",
			Name:       "FastBull 即时",
			Domain:     "https://www.fastbull.com",
			URLPattern: "https://www.fastbull.com/cn/express-news",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "text/html",
			},
		},
		{
			ID:         "jin10",
			Name:       "金十快讯",
			Domain:     "https://www.jin10.com",
			URLPattern: "https://www.jin10.com/flash_newest.js",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 2,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/javascript",
			},
		},
		{
			ID:         "kaopu",
			Name:       "靠谱新闻",
			Domain:     "https://kaopu.news",
			URLPattern: "https://kaopustorage.blob.core.windows.net/jsondata/news_list_beta_hans_0.json",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 2,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/json",
			},
		},
		{
			ID:         "nowcoder",
			Name:       "牛客热搜",
			Domain:     "https://www.nowcoder.com",
			URLPattern: "https://gw-c.nowcoder.com/api/sparta/hot-search/top-hot-pc?size=20",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 2,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/json",
			},
		},
		{
			ID:         "ifeng",
			Name:       "凤凰网热点",
			Domain:     "https://www.ifeng.com",
			URLPattern: "https://www.ifeng.com/",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "text/html",
			},
		},
		{
			ID:            "chongbuluo",
			Name:          "虫部落热帖",
			Domain:        "https://www.chongbuluo.com",
			URLPattern:    "https://www.chongbuluo.com/forum.php?mod=guide&view=hot",
			Type:          "html",
			IsActive:      true,
			CrawlDelay:    3,
			Method:        "GET",
			Selector:      ".bmw",
			ItemSelector:  "table tr",
			TitleSelector: ".common .xst",
			LinkSelector:  ".common a[href]",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			},
		},
		{
			ID:         "sputniknewscn",
			Name:       "俄罗斯卫星通讯社中文",
			Domain:     "https://sputniknews.cn",
			URLPattern: "https://sputniknews.cn/services/widget/lenta/",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "text/html",
			},
		},
		{
			ID:         "producthunt",
			Name:       "Product Hunt 热门",
			Domain:     "https://www.producthunt.com",
			URLPattern: "https://api.producthunt.com/v2/api/graphql",
			Type:       "api",
			IsActive:   true, // 启用，需要环境变量 PRODUCTHUNT_API_TOKEN
			CrawlDelay: 10, // 10秒延迟，遵守API限制
			Method:     "POST",
			RequestBody: `{"query":"query { posts(order: VOTES, first: 20) { edges { node { id name tagline url website votesCount createdAt featuredAt } } } }"}`,
			Headers: map[string]string{
				"Accept":       "application/json",
				"Content-Type": "application/json",
				"Authorization": "Bearer ${PRODUCTHUNT_API_TOKEN}", // 将在运行时替换
			},
		},
		{
			ID:         "xueqiu",
			Name:       "雪球热门股票(备用)",
			Domain:     "https://xueqiu.com",
			URLPattern: "https://xueqiu.com/service/v5/stock/screener/quote/list?page=1&size=10&order_by=volume&order=desc",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent":      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Referer":         "https://xueqiu.com/",
				"Accept":          "application/json, text/plain, */*",
				"Accept-Language": "zh-CN,zh;q=0.9",
			},
		},
		{
			ID:         "pcbeta",
			Name:       "远景之家",
			Domain:     "https://bbs.pcbeta.com",
			URLPattern: "https://bbs.pcbeta.com/forum.php?mod=rss&fid=521&auth=0",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/rss+xml",
			},
		},
		// 澎湃新闻热门
		{
			ID:         "pengpai",
			Name:       "澎湃新闻热门",
			Domain:     "https://www.thepaper.cn",
			URLPattern: "https://www.thepaper.cn/",
			Type:       "html",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Selector:   ".news-item, .recommend-item, .hot-news-item",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
			},
		},
		// Steam游戏在线排行榜
		{
			ID:         "steam-ranking",
			Name:       "Steam游戏在线排行榜",
			Domain:     "https://store.steampowered.com",
			URLPattern: "https://store.steampowered.com/stats/",
			Type:       "html",
			IsActive:   true,
			CrawlDelay: 5,
			Method:     "GET",
			Selector:   "#detailStats tr.player_count_row",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
			},
		},
		// 39. LinuxDo 热门话题 (API)
		{
			ID:         "linuxdo-hot",
			Name:       "LinuxDo 热门话题",
			Domain:     "https://linux.do",
			URLPattern: "https://linux.do/categories.json",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 5,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/json",
			},
		},
		// 40. LinuxDo 最新话题 (API)
		{
			ID:         "linuxdo-latest",
			Name:       "LinuxDo 最新话题",
			Domain:     "https://linux.do",
			URLPattern: "https://linux.do/latest.json?no_definitions=true",
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 3,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/json",
			},
		},
		// 41. LinuxDo 技术话题 (API)
		{
			ID:         "linuxdo-tech",
			Name:       "LinuxDo 技术讨论",
			Domain:     "https://linux.do",
			URLPattern: "https://linux.do/c/8.json", // 技术分类ID
			Type:       "api",
			IsActive:   true,
			CrawlDelay: 4,
			Method:     "GET",
			Headers: map[string]string{
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				"Accept":     "application/json",
			},
		},
	}
}

// GetSourceByID 根据ID获取数据源
func GetSourceByID(sources []Source, id string) (*Source, error) {
	for i := range sources {
		if sources[i].ID == id {
			return &sources[i], nil
		}
	}
	return nil, fmt.Errorf("未找到数据源: %s", id)
}

// UpdateLastCrawl 更新数据源的最后爬取时间
func UpdateLastCrawl(source *Source) {
	source.LastCrawl = time.Now().Unix()
}
