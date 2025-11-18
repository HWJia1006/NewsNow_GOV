package ai

import (
    "log"
)

type AdapterRegistry struct {
    adapters []AIAdapter
    logger   *log.Logger
}

func NewAdapterRegistry(cfg *PlatformConfig, logger *log.Logger) *AdapterRegistry {
    if logger == nil { logger = log.Default() }
    r := &AdapterRegistry{logger: logger}
    for _, p := range cfg.Platforms {
        rlCfg := cfg.RateLimit[p.Name]
        rl := NewSimpleRateLimiter(rlCfg.RequestsPerMin, rlCfg.Burst)
        switch p.Name {
        case "qwen":
            r.adapters = append(r.adapters, NewQwenAdapter(p, cfg.Timeout, rl, logger))
        case "kimi":
            r.adapters = append(r.adapters, NewKimiAdapter(p, cfg.Timeout, rl, logger))
        case "doubao":
            r.adapters = append(r.adapters, NewDoubaoAdapter(p, cfg.Timeout, rl, logger))
        }
    }
    return r
}

func (r *AdapterRegistry) List() []AIAdapter { return r.adapters }

func (r *AdapterRegistry) Update(cfg *PlatformConfig) {
    *r = *NewAdapterRegistry(cfg, r.logger)
}
