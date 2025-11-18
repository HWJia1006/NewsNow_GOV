package monitor

import (
    "github.com/prometheus/client_golang/prometheus"
)

var CacheHits = prometheus.NewCounterVec(prometheus.CounterOpts{Name: "newsnow_cache_hits", Help: "cache hits"}, []string{"source"})
var CacheMisses = prometheus.NewCounterVec(prometheus.CounterOpts{Name: "newsnow_cache_misses", Help: "cache misses"}, []string{"source"})
var FetchDuration = prometheus.NewHistogramVec(prometheus.HistogramOpts{Name: "newsnow_fetch_duration_ms", Help: "fetch duration", Buckets: prometheus.LinearBuckets(50, 50, 20)}, []string{"source"})

func Init() {
    prometheus.MustRegister(CacheHits)
    prometheus.MustRegister(CacheMisses)
    prometheus.MustRegister(FetchDuration)
}

func Hit(id string) { CacheHits.WithLabelValues(id).Inc() }
func Miss(id string) { CacheMisses.WithLabelValues(id).Inc() }
func Observe(id string, ms int) { FetchDuration.WithLabelValues(id).Observe(float64(ms)) }
