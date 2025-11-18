package model

import (
	"fmt"
	"strconv"
	"time"
)

// RelativeTime 计算相对时间字符串（参考前端实现）
func RelativeTime(timestamp int64) string {
	if timestamp == 0 {
		return "未知时间"
	}

	now := time.Now()
	pastTime := time.UnixMilli(timestamp)
	diff := now.Sub(pastTime)

	// 时间差小于1分钟
	if diff < time.Minute {
		return "刚刚"
	}

	// 时间差小于1小时
	if diff < time.Hour {
		minutes := int(diff.Minutes())
		return fmt.Sprintf("%d分钟前", minutes)
	}

	// 时间差小于1天
	if diff < 24*time.Hour {
		hours := int(diff.Hours())
		return fmt.Sprintf("%d小时前", hours)
	}

	// 时间差小于7天
	if diff < 7*24*time.Hour {
		days := int(diff.Hours() / 24)
		return fmt.Sprintf("%d天前", days)
	}

	// 超过7天，显示具体日期
	return pastTime.Format("2006-01-02")
}

// DetailedRelativeTime 详细的相对时间信息
type DetailedRelativeTime struct {
	Timestamp     int64  `json:"timestamp"`
	RelativeText  string `json:"relative_text"`
	ISOTime       string `json:"iso_time"`
	MinutesAgo    int    `json:"minutes_ago"`
	HoursAgo      int    `json:"hours_ago"`
	DaysAgo       int    `json:"days_ago"`
	IsFresh       bool   `json:"is_fresh"`
}

// GetDetailedRelativeTime 获取详细的相对时间信息
func GetDetailedRelativeTime(timestamp int64) DetailedRelativeTime {
	if timestamp == 0 {
		return DetailedRelativeTime{
			Timestamp:    0,
			RelativeText: "未知时间",
			ISOTime:      "",
			IsFresh:      false,
		}
	}

	now := time.Now()
	pastTime := time.UnixMilli(timestamp)
	diff := now.Sub(pastTime)

	minutesAgo := int(diff.Minutes())
	hoursAgo := int(diff.Hours())
	daysAgo := int(diff.Hours() / 24)

	// 判断是否为"新鲜"数据（5分钟内）
	isFresh := diff < 5*time.Minute

	return DetailedRelativeTime{
		Timestamp:    timestamp,
		RelativeText: RelativeTime(timestamp),
		ISOTime:      pastTime.Format(time.RFC3339),
		MinutesAgo:   minutesAgo,
		HoursAgo:     hoursAgo,
		DaysAgo:      daysAgo,
		IsFresh:      isFresh,
	}
}

// EnhancedSourceResponse 增强的数据源响应，包含时间信息
type EnhancedSourceResponse struct {
	Status      string                 `json:"status"`
	ID          string                 `json:"id"`
	UpdatedTime int64                  `json:"updated_time"`
	Items       []NewsItem             `json:"items"`
	TimeInfo    DetailedRelativeTime   `json:"time_info"`
	SourceType  string                 `json:"source_type,omitempty"`
	Interval    string                 `json:"interval,omitempty"`
}

// ToEnhancedResponse 转换为增强响应
func ToEnhancedResponse(resp SourceResponse, sourceType string, interval time.Duration) EnhancedSourceResponse {
	// 处理UpdatedTime类型转换
	var updatedTime int64
	switch v := resp.UpdatedTime.(type) {
	case int64:
		updatedTime = v
	case int:
		updatedTime = int64(v)
	case float64:
		updatedTime = int64(v)
	case string:
		if parsed, err := strconv.ParseInt(v, 10, 64); err == nil {
			updatedTime = parsed
		} else {
			updatedTime = time.Now().UnixMilli()
		}
	default:
		updatedTime = time.Now().UnixMilli()
	}

	return EnhancedSourceResponse{
		Status:      resp.Status,
		ID:          resp.ID,
		UpdatedTime: updatedTime,
		Items:       resp.Items,
		TimeInfo:    GetDetailedRelativeTime(updatedTime),
		SourceType:  sourceType,
		Interval:    formatDuration(interval),
	}
}

// formatDuration 格式化时间间隔
func formatDuration(d time.Duration) string {
	if d < time.Minute {
		return fmt.Sprintf("%.0f秒", d.Seconds())
	}
	if d < time.Hour {
		return fmt.Sprintf("%.0f分钟", d.Minutes())
	}
	if d < 24*time.Hour {
		return fmt.Sprintf("%.0f小时", d.Hours())
	}
	return fmt.Sprintf("%.0f天", d.Hours()/24)
}

// CacheTimestampInfo 缓存时间戳信息
type CacheTimestampInfo struct {
	SourceID      string               `json:"source_id"`
	LastUpdated   int64                `json:"last_updated"`
	TimeInfo      DetailedRelativeTime `json:"time_info"`
	NextUpdate    int64                `json:"next_update"`
	NextUpdateText string              `json:"next_update_text"`
	Interval      time.Duration        `json:"interval_ms"`
}

// GetCacheTimestampInfo 获取缓存时间戳信息
func GetCacheTimestampInfo(sourceID string, lastUpdated int64, interval time.Duration) CacheTimestampInfo {
	nextUpdate := lastUpdated + interval.Milliseconds()
	now := time.Now().UnixMilli()

	var nextUpdateText string
	if nextUpdate > now {
		nextDiff := time.Duration(nextUpdate-now) * time.Millisecond
		nextUpdateText = formatDuration(nextDiff) + "后"
	} else {
		nextUpdateText = "需要立即更新"
	}

	return CacheTimestampInfo{
		SourceID:       sourceID,
		LastUpdated:    lastUpdated,
		TimeInfo:       GetDetailedRelativeTime(lastUpdated),
		NextUpdate:     nextUpdate,
		NextUpdateText: nextUpdateText,
		Interval:       interval,
	}
}