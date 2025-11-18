package httpclient

import (
    "bytes"
    "encoding/json"
    "errors"
    "io"
    "math/rand"
    "net/http"
    "net/url"
    "os"
    "strings"
    "time"
    "github.com/PuerkitoBio/goquery"
    "crypto/sha1"
    "encoding/hex"
    "fmt"
)

type Client struct {
    hc      *http.Client
    ua      string
    timeout time.Duration
    retry   int
    proxies []string
}

var def *Client

func Default() *Client {
    if def != nil {
        return def
    }
    proxies := []string{}
    if pv := os.Getenv("NEWSNOW_PROXIES"); pv != "" {
        for _, s := range strings.Split(pv, ",") {
            s = strings.TrimSpace(s)
            if s != "" { proxies = append(proxies, s) }
        }
    }
    def = &Client{
        hc: &http.Client{Timeout: 10 * time.Second},
        ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
        timeout: 10 * time.Second,
        retry: 4,
        proxies: proxies,
    }
    return def
}

func (c *Client) do(req *http.Request) (*http.Response, error) {
    req.Header.Set("User-Agent", c.ua)
    var resp *http.Response
    var err error
    base := 250 * time.Millisecond
    for i := 0; i < c.retry; i++ {
        var hc http.Client
        hc.Timeout = c.timeout
        if len(c.proxies) > 0 {
            idx := i % len(c.proxies)
            p := c.proxies[idx]
            if u, perr := url.Parse(p); perr == nil {
                hc.Transport = &http.Transport{Proxy: http.ProxyURL(u)}
            }
        }
        resp, err = hc.Do(req)
        if err == nil && resp != nil && resp.StatusCode < 500 {
            return resp, nil
        }
        jitter := time.Duration(rand.Intn(200)) * time.Millisecond
        delay := base * time.Duration(1<<i)
        if delay > 2*time.Second { delay = 2 * time.Second }
        time.Sleep(delay + jitter)
    }
    if err != nil {
        return nil, err
    }
    return resp, nil
}

func (c *Client) Get(url string, headers map[string]string) ([]byte, int, error) {
    req, _ := http.NewRequest("GET", url, nil)
    for k, v := range headers {
        req.Header.Set(k, v)
    }
    resp, err := c.do(req)
    if err != nil {
        return nil, 0, err
    }
    defer resp.Body.Close()
    b, err := io.ReadAll(resp.Body)
    if err != nil {
        return nil, resp.StatusCode, err
    }
    return b, resp.StatusCode, nil
}

func (c *Client) GetJSON(url string, headers map[string]string, v any) (int, error) {
    headersCopy := map[string]string{}
    for k, v2 := range headers {
        headersCopy[k] = v2
    }
    if _, ok := headersCopy["Accept"]; !ok {
        headersCopy["Accept"] = "application/json, text/plain, */*"
    }
    b, code, err := c.Get(url, headersCopy)
    if err != nil {
        return code, err
    }
    if code < 200 || code >= 300 {
        return code, errors.New("bad status")
    }
    return code, json.Unmarshal(b, v)
}

func (c *Client) PostJSON(url string, headers map[string]string, body any, v any) (int, error) {
    data, _ := json.Marshal(body)
    req, _ := http.NewRequest("POST", url, bytes.NewReader(data))
    for k, v2 := range headers {
        req.Header.Set(k, v2)
    }
    req.Header.Set("Content-Type", "application/json")
    resp, err := c.do(req)
    if err != nil {
        return 0, err
    }
    defer resp.Body.Close()
    b, err := io.ReadAll(resp.Body)
    if err != nil {
        return resp.StatusCode, err
    }
    if v != nil {
        if err := json.Unmarshal(b, v); err != nil {
            return resp.StatusCode, err
        }
    }
    return resp.StatusCode, nil
}

func (c *Client) GetHTML(url string, headers map[string]string) (*goquery.Document, int, error) {
    b, code, err := c.Get(url, headers)
    if err != nil {
        return nil, code, err
    }
    doc, err := goquery.NewDocumentFromReader(bytes.NewReader(b))
    if err != nil {
        return nil, code, err
    }
    return doc, code, nil
}

func GetHeaders(sourceID string) map[string]string {
    ua := "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36"
    h := map[string]string{"User-Agent": ua}
    sid := strings.ToLower(sourceID)
    if strings.Contains(sid, "weibo") {
        h["Referer"] = "https://m.weibo.cn/"
        h["X-Requested-With"] = "XMLHttpRequest"
    }
    if strings.Contains(sid, "douyin") || strings.Contains(sid, "kuaishou") {
        h["Cookie"] = GenerateDouyinCookie()
    }
    if strings.Contains(sid, "coolapk") || strings.Contains(sid, "kuan") {
        h["App-Token"] = GenerateCoolapkAppToken()
    }
    return h
}

func GenerateCoolapkAppToken() string {
    ts := time.Now().Unix()
    raw := fmt.Sprintf("coolapk-%d", ts)
    sum := sha1.Sum([]byte(raw))
    return hex.EncodeToString(sum[:])
}

func GenerateDouyinCookie() string {
    r := rand.New(rand.NewSource(time.Now().UnixNano()))
    return fmt.Sprintf("tt_webid=%d;", r.Int63())
}
