package api

import (
    "context"
    "time"
    "net/http"
    "github.com/gin-gonic/gin"
    "newsnow/internal/model"
    "newsnow/internal/service"
    "golang.org/x/sync/errgroup"
)

type cacheBatchRepo interface{ GetBatchCtx(context.Context, []string) ([]struct{ ID string; Items []model.NewsItem; Updated int64 }, error) }

func EntireBatch(svc *service.SourceService, repo cacheBatchRepo) gin.HandlerFunc {
    return func(c *gin.Context) {
        v, ok := c.Get("batch_ids")
        if !ok { c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "missing ids"}); return }
        ids := v.([]string)
        ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
        defer cancel()
        if c.Query("latest") == "true" {
            g, _ := errgroup.WithContext(ctx)
            out := make([]model.SourceResponse, len(ids))
            for i := range ids {
                i := i
                g.Go(func() error {
                    res, err := svc.GetSource(ids[i], true)
                    if err != nil {
                        out[i] = model.SourceResponse{Status: "error", ID: ids[i], UpdatedTime: time.Now().UnixMilli(), Items: []model.NewsItem{}}
                        return nil
                    }
                    out[i] = res
                    return nil
                })
            }
            _ = g.Wait()
            c.JSON(http.StatusOK, out)
            return
        }
        rows, err := repo.GetBatchCtx(ctx, ids)
        if err != nil { c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "db error"}); return }
        now := time.Now().UnixMilli()
        out := make([]model.SourceResponse, 0, len(rows))
        for _, row := range rows {
            ts := row.Updated
            if now-row.Updated < svc.IntervalMillis() { ts = now }
            items := row.Items
            if len(items) > 30 { items = items[:30] }
            out = append(out, model.SourceResponse{Status: "cache", ID: row.ID, UpdatedTime: ts, Items: items})
        }
        c.JSON(http.StatusOK, out)
    }
}
