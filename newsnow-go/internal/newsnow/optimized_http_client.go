package newsnow

import (
	"context"
	"crypto/tls"
	"net"
	"net/http"
	"sync"
	"time"
)

// OptimizedHTTPClient 优化的HTTP客户端池
type OptimizedHTTPClient struct {
	clients map[string]*http.Client
	mutex   sync.RWMutex
	config  *ClientConfig
}

// ClientConfig HTTP客户端配置
type ClientConfig struct {
	MaxIdleConns        int
	MaxIdleConnsPerHost int
	MaxConnsPerHost     int
	IdleConnTimeout     time.Duration
	DialTimeout         time.Duration
	ResponseTimeout     time.Duration
	TLSHandshakeTimeout time.Duration
	ExpectContinueTimeout time.Duration
	EnableHTTP2         bool
	InsecureSkipVerify  bool
}

// DefaultClientConfig 返回默认的客户端配置
func DefaultClientConfig() *ClientConfig {
	return &ClientConfig{
		MaxIdleConns:         200,                // 最大空闲连接数
		MaxIdleConnsPerHost:  20,                 // 每个主机最大空闲连接数
		MaxConnsPerHost:      100,                // 每个主机最大连接数
		IdleConnTimeout:      90 * time.Second,   // 空闲连接超时时间
		DialTimeout:          10 * time.Second,   // 连接超时
		ResponseTimeout:      30 * time.Second,   // 响应超时
		TLSHandshakeTimeout:  10 * time.Second,   // TLS握手超时
		ExpectContinueTimeout: 1 * time.Second,   // Expect Continue超时
		EnableHTTP2:          true,               // 启用HTTP/2
		InsecureSkipVerify:   false,              // 验证SSL证书
	}
}

// NewOptimizedHTTPClient 创建优化的HTTP客户端池
func NewOptimizedHTTPClient(config *ClientConfig) *OptimizedHTTPClient {
	if config == nil {
		config = DefaultClientConfig()
	}

	return &OptimizedHTTPClient{
		clients: make(map[string]*http.Client),
		config:  config,
	}
}

// GetClient 获取或创建针对特定源的HTTP客户端
func (c *OptimizedHTTPClient) GetClient(sourceID string) *http.Client {
	c.mutex.RLock()
	if client, exists := c.clients[sourceID]; exists {
		c.mutex.RUnlock()
		return client
	}
	c.mutex.RUnlock()

	// 使用写锁创建新客户端
	c.mutex.Lock()
	defer c.mutex.Unlock()

	// 双重检查
	if client, exists := c.clients[sourceID]; exists {
		return client
	}

	client := c.createOptimizedClient(sourceID)
	c.clients[sourceID] = client

	return client
}

// createOptimizedClient 创建优化的HTTP客户端
func (c *OptimizedHTTPClient) createOptimizedClient(sourceID string) *http.Client {
	// 创建自定义传输层
	transport := &http.Transport{
		MaxIdleConns:        c.config.MaxIdleConns,
		MaxIdleConnsPerHost: c.config.MaxIdleConnsPerHost,
		MaxConnsPerHost:     c.config.MaxConnsPerHost,
		IdleConnTimeout:     c.config.IdleConnTimeout,

		// 连接超时配置
		DialContext: (&net.Dialer{
			Timeout:   c.config.DialTimeout,
			KeepAlive: 30 * time.Second,
		}).DialContext,

		// TLS配置
		TLSClientConfig: &tls.Config{
			InsecureSkipVerify: c.config.InsecureSkipVerify,
			MinVersion:         tls.VersionTLS12,
		},

		// 响应超时
		ResponseHeaderTimeout: c.config.ResponseTimeout,
		TLSHandshakeTimeout:   c.config.TLSHandshakeTimeout,
		ExpectContinueTimeout: c.config.ExpectContinueTimeout,

		// 启用HTTP/2
		ForceAttemptHTTP2: c.config.EnableHTTP2,

		// 禁用压缩（根据需要）
		DisableCompression: false,
	}

	// 根据源类型进行特殊配置
	transport = c.customizeTransportForSource(transport, sourceID)

	return &http.Client{
		Transport: transport,
		Timeout:   c.config.ResponseTimeout,
	}
}

// customizeTransportForSource 根据源类型自定义传输层配置
func (c *OptimizedHTTPClient) customizeTransportForSource(transport *http.Transport, sourceID string) *http.Transport {
	switch sourceID {
	case "weibo", "zhihu", "bilibili":
		// 社交媒体源：优化连接复用
		transport.MaxIdleConnsPerHost = 30
		transport.IdleConnTimeout = 120 * time.Second

	case "github", "v2ex", "hackernews":
		// 技术站点：优化HTTP/2性能
		transport.ForceAttemptHTTP2 = true
		transport.MaxIdleConnsPerHost = 15

	case "xueqiu", "wallstreetcn", "cls":
		// 金融数据源：降低超时时间
		transport.ResponseHeaderTimeout = 15 * time.Second
		transport.DialContext = (&net.Dialer{
			Timeout:   5 * time.Second,
			KeepAlive: 30 * time.Second,
		}).DialContext

	case "baidu", "toutiao", "douyin":
		// 大型平台：增加连接池大小
		transport.MaxIdleConnsPerHost = 25
		transport.MaxConnsPerHost = 150

	default:
		// 默认配置
	}

	return transport
}

// Close 关闭所有客户端连接
func (c *OptimizedHTTPClient) Close() {
	c.mutex.Lock()
	defer c.mutex.Unlock()

	for _, client := range c.clients {
		if transport, ok := client.Transport.(*http.Transport); ok {
			transport.CloseIdleConnections()
		}
	}

	c.clients = make(map[string]*http.Client)
}

// GetStats 获取连接池统计信息
func (c *OptimizedHTTPClient) GetStats() map[string]interface{} {
	c.mutex.RLock()
	defer c.mutex.RUnlock()

	stats := map[string]interface{}{
		"total_clients": len(c.clients),
		"config": map[string]interface{}{
			"max_idle_conns":         c.config.MaxIdleConns,
			"max_idle_conns_per_host": c.config.MaxIdleConnsPerHost,
			"max_conns_per_host":     c.config.MaxConnsPerHost,
			"idle_conn_timeout":      c.config.IdleConnTimeout.String(),
			"enable_http2":           c.config.EnableHTTP2,
		},
	}

	return stats
}

// HealthCheck 检查客户端健康状态
func (c *OptimizedHTTPClient) HealthCheck(ctx context.Context) map[string]bool {
	c.mutex.RLock()
	defer c.mutex.RUnlock()

	results := make(map[string]bool)

	for sourceID, client := range c.clients {
		// 创建一个简单的健康检查请求
		req, err := http.NewRequestWithContext(ctx, "HEAD", "https://httpbin.org/status/200", nil)
		if err != nil {
			results[sourceID] = false
			continue
		}

		resp, err := client.Do(req)
		if err != nil {
			results[sourceID] = false
			continue
		}

		results[sourceID] = resp.StatusCode < 500
		resp.Body.Close()
	}

	return results
}