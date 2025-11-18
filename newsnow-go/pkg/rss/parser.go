package rss

import (
    "time"
    "github.com/mmcdole/gofeed"
    "newsnow/internal/model"
)

func ParseURL(feedURL string, hiddenDate bool) ([]model.NewsItem, error) {
    fp := gofeed.NewParser()
    f, err := fp.ParseURL(feedURL)
    if err != nil { return nil, err }
    out := make([]model.NewsItem, 0, len(f.Items))
    for _, it := range f.Items {
        ni := model.NewsItem{ID: it.Link, Title: it.Title, URL: it.Link}
        if !hiddenDate {
            if it.PublishedParsed != nil { ni.PubDate = it.PublishedParsed.UnixMilli() } else { ni.PubDate = time.Now().UnixMilli() }
        }
        out = append(out, ni)
    }
    return out, nil
}
