package ai

import (
    "encoding/json"
    "fmt"
    "os"
    "sync"
    "time"
)

type Platform struct {
    Name           string            `json:"name"`
    BaseURL        string            `json:"base_url"`
    AuthType       string            `json:"auth_type"`
    DefaultHeaders map[string]string `json:"default_headers"`
}

type RateLimitCfg struct {
    RequestsPerMin int `json:"requests_per_min"`
    Burst          int `json:"burst"`
}

type PlatformConfig struct {
    Platforms []Platform            `json:"platforms"`
    RateLimit map[string]RateLimitCfg `json:"rate_limit"`
    Timeout   int64                 `json:"timeout"`
}

func LoadPlatformsConfig(path string) (*PlatformConfig, error) {
    b, err := os.ReadFile(path)
    if err != nil {
        return nil, fmt.Errorf("读取平台配置失败: %w", err)
    }
    var cfg PlatformConfig
    if err := json.Unmarshal(b, &cfg); err != nil {
        return nil, fmt.Errorf("解析平台配置失败: %w", err)
    }
    return &cfg, nil
}

type HotReloader struct {
    Path      string
    Interval  time.Duration
    LastMod   time.Time
    mu        sync.RWMutex
    Config    *PlatformConfig
    onUpdate  func(*PlatformConfig)
    stopCh    chan struct{}
}

func NewHotReloader(path string, interval time.Duration, onUpdate func(*PlatformConfig)) (*HotReloader, error) {
    cfg, err := LoadPlatformsConfig(path)
    if err != nil {
        return nil, err
    }
    fi, _ := os.Stat(path)
    hr := &HotReloader{Path: path, Interval: interval, LastMod: fi.ModTime(), Config: cfg, onUpdate: onUpdate, stopCh: make(chan struct{})}
    return hr, nil
}

func (h *HotReloader) Start() {
    go func() {
        t := time.NewTicker(h.Interval)
        defer t.Stop()
        for {
            select {
            case <-t.C:
                fi, err := os.Stat(h.Path)
                if err != nil {
                    continue
                }
                if fi.ModTime().After(h.LastMod) {
                    cfg, err := LoadPlatformsConfig(h.Path)
                    if err != nil {
                        continue
                    }
                    h.mu.Lock()
                    h.Config = cfg
                    h.LastMod = fi.ModTime()
                    h.mu.Unlock()
                    if h.onUpdate != nil {
                        h.onUpdate(cfg)
                    }
                }
            case <-h.stopCh:
                return
            }
        }
    }()
}

func (h *HotReloader) Stop() { close(h.stopCh) }
