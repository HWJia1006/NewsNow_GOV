package model

import (
    "encoding/json"
    "gorm.io/datatypes"
)

type NewsItemExtra struct {
    Info  string      `json:"info,omitempty"`  // 附加信息(如浏览量、作者)
    Hover string      `json:"hover,omitempty"` // 悬停提示(如摘要)
    Icon  interface{} `json:"icon,omitempty"`  // 图标URL
    Date  interface{} `json:"date,omitempty"`  // 格式化日期
    Diff  int         `json:"diff,omitempty"`  // 排名变化
}

type NewsItem struct {
    ID        string                 `json:"id"`                  // 唯一标识符
    Title     string                 `json:"title"`               // 新闻标题
    URL       string                 `json:"url"`                 // 新闻链接
    MobileURL string                 `json:"mobileUrl,omitempty"` // 移动端链接
    PubDate   interface{}            `json:"pubDate,omitempty"`    // 发布时间 (number | string)
    Extra     map[string]interface{} `json:"extra,omitempty"`     // 扩展信息
}

type SourceResponse struct {
    Status     string                 `json:"status"`      // "success" | "cache"
    ID         string                 `json:"id"`          // 新闻源ID
    UpdatedTime interface{}            `json:"updatedTime"` // 更新时间戳 (number | string)
    Items      []NewsItem              `json:"items"`       // 新闻条目数组
    Extra      map[string]interface{} `json:"extra,omitempty"` // 扩展信息
}

type Cache struct {
    ID      string         `gorm:"primaryKey;size:128"`
    Updated int64          `gorm:"index"`
    Data    datatypes.JSON `gorm:"type:json"`
}

type User struct {
    ID      string         `gorm:"primaryKey;size:128"`
    Email   string         `gorm:"size:255"`
    Data    datatypes.JSON `gorm:"type:json"`
    Type    string         `gorm:"size:32"`
    Created int64
    Updated int64
}

func MarshalNews(items []NewsItem) ([]byte, error) {
    return json.Marshal(items)
}

func UnmarshalNews(b []byte) ([]NewsItem, error) {
    var items []NewsItem
    err := json.Unmarshal(b, &items)
    return items, err
}

type NewsItemDB struct {
    ID        string         `gorm:"primaryKey;size:255"`
    SourceID  string         `gorm:"size:128;not null;index"`
    Title     string         `gorm:"size:512;not null"`
    URL       string         `gorm:"size:1024;not null"`
    MobileURL string         `gorm:"size:1024"`
    PubDate   int64          `gorm:"type:bigint"`
    Extra     datatypes.JSON `gorm:"type:longtext"`
    CreatedAt int64          `gorm:"autoCreateTime"`
}

func (NewsItemDB) TableName() string {
    return "news_item"
}

type FetchRun struct {
    ID         uint64 `gorm:"primaryKey;autoIncrement"`
    SourceID   string `gorm:"size:128;index"`
    Count      int
    Status     string `gorm:"size:16"`
    DurationMS int
    CreatedAt  int64
}
