package middleware

import (
    "net/http"
    "os"
    "strconv"
    "github.com/gin-gonic/gin"
    "golang.org/x/sync/semaphore"
)

var sem = semaphore.NewWeighted(int64(initLimit()))

func initLimit() int {
    v := os.Getenv("NEWSNOW_MAX_CONCURRENCY")
    if v == "" { return 10 }
    n, err := strconv.Atoi(v)
    if err != nil || n <= 0 { return 10 }
    return n
}

func ConcurrencyLimiter() gin.HandlerFunc {
    return func(c *gin.Context) {
        if err := sem.Acquire(c.Request.Context(), 1); err != nil {
            c.JSON(http.StatusTooManyRequests, gin.H{"code": 429, "message": "too many requests"})
            c.Abort()
            return
        }
        defer sem.Release(1)
        c.Next()
    }
}
