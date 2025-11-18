package main

import (
    "encoding/json"
    "fmt"
    "net/url"
    "os"
    "path/filepath"
    "runtime"
    "sort"
    "strings"
    "sync"
    "time"
    "newsnow/internal/model"
    "newsnow/internal/registry"
    "newsnow/internal/source"
)

type Metrics struct {
    SampleCount            int            `json:"sample_count"`
    DurationMS             int            `json:"duration_ms"`
    Success                bool           `json:"success"`
    Errors                 []string       `json:"errors,omitempty"`
    FieldCompletenessRate  map[string]int `json:"field_completeness_rate"`
    URLValidRate           int            `json:"url_valid_rate"`
    PubDatePresentRate     int            `json:"pub_date_present_rate"`
    DuplicateRate          int            `json:"duplicate_rate"`
    Attempts               int            `json:"attempts"`
    SuccessRate            int            `json:"success_rate"`
}

type Result struct {
    SourceID   string  `json:"source_id"`
    Metrics    Metrics `json:"metrics"`
    DatasetRef string  `json:"dataset_ref"`
    Note       string  `json:"note,omitempty"`
}

type Report struct {
    GeneratedAt    int64    `json:"generated_at"`
    TargetSample   int      `json:"target_sample"`
    Results        []Result `json:"results"`
    Summary        struct {
        TotalSources int `json:"total_sources"`
        SuccessCount int `json:"success_count"`
        AverageItems int `json:"average_items"`
    } `json:"summary"`
}

func ensureDir(p string) error { return os.MkdirAll(p, 0755) }

func saveJSON(p string, v any) error {
    b, err := json.MarshalIndent(v, "", "  ")
    if err != nil { return err }
    return os.WriteFile(p, b, 0644)
}

func validURL(s string) bool {
    if s == "" { return false }
    u, err := url.ParseRequestURI(s)
    if err != nil { return false }
    if u.Scheme == "" || u.Host == "" { return false }
    return true
}

func pct(n, d int) int { if d == 0 { return 0 }; return int(float64(n) * 100.0 / float64(d) + 0.5) }

func analyze(items []model.NewsItem, dur time.Duration) Metrics {
    total := len(items)
    hasID, hasTitle, hasURL := 0, 0, 0
    urlValid, pubDate := 0, 0
    seen := map[string]bool{}
    dup := 0
    for _, it := range items {
        if strings.TrimSpace(it.ID) != "" { hasID++ }
        if strings.TrimSpace(it.Title) != "" { hasTitle++ }
        if strings.TrimSpace(it.URL) != "" { hasURL++ }
        if validURL(it.URL) { urlValid++ }
        if it.PubDate != 0 { pubDate++ }
        if it.ID != "" {
            if seen[it.ID] { dup++ } else { seen[it.ID] = true }
        }
    }
    return Metrics{
        SampleCount: total,
        DurationMS:  int(dur.Milliseconds()),
        Success:     total > 0,
        FieldCompletenessRate: map[string]int{
            "id":    pct(hasID, total),
            "title": pct(hasTitle, total),
            "url":   pct(hasURL, total),
        },
        URLValidRate:       pct(urlValid, total),
        PubDatePresentRate: pct(pubDate, total),
        DuplicateRate:      pct(dup, total),
    }
}

func main() {
    _ = ensureDir("logs/datasets")
    _ = ensureDir("logs/reports")
    source.RegisterDefaults()
    ids := registry.List()
    sort.Strings(ids)
    target := 200
    report := Report{GeneratedAt: time.Now().Unix(), TargetSample: target}
    totalItems := 0
    success := 0
    attempts := 3
    cpus := runtime.NumCPU()
    if cpus < 2 { cpus = 2 }
    sem := make(chan struct{}, cpus)
    var mu sync.Mutex
    var wg sync.WaitGroup
    for _, id := range ids {
        id := id
        f, ok := registry.Get(id)
        if !ok { continue }
        wg.Add(1)
        sem <- struct{}{}
        go func() {
            defer func() { <-sem; wg.Done() }()
            best := []model.NewsItem{}
            dur := time.Duration(0)
            succ := 0
            errs := []string{}
            for i := 0; i < attempts; i++ {
                st := time.Now()
                items, err := f(nil)
                d := time.Since(st)
                if err == nil && len(items) > 0 {
                    succ++
                    if len(items) > len(best) { best = items; dur = d }
                } else if err != nil {
                    errs = append(errs, err.Error())
                }
            }
            if len(best) > target { best = best[:target] }
            datasetPath := filepath.Join("logs/datasets", id+".json")
            _ = saveJSON(datasetPath, best)
            m := analyze(best, dur)
            m.Errors = errs
            m.Attempts = attempts
            m.SuccessRate = pct(succ, attempts)
            note := ""
            if m.SampleCount < 100 { note = "样本少于100，源可用量有限或受限" }
            mu.Lock()
            if m.Success { success++ }
            totalItems += m.SampleCount
            report.Results = append(report.Results, Result{SourceID: id, Metrics: m, DatasetRef: datasetPath, Note: note})
            mu.Unlock()
        }()
    }
    wg.Wait()
    if len(ids) > 0 {
        report.Summary.TotalSources = len(ids)
        report.Summary.SuccessCount = success
        report.Summary.AverageItems = totalItems / len(ids)
    }
    _ = saveJSON("logs/reports/source_extract_report.json", report)
    fmt.Println("OK logs/reports/source_extract_report.json")
}
