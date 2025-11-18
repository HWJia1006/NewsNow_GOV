package middleware

import (
    "time"
    "github.com/gin-gonic/gin"
    nlog "newsnow/internal/log"
    "go.uber.org/zap"
)

func RequestLogger() gin.HandlerFunc {
    return func(c *gin.Context) {
        start := time.Now()
        c.Next()
        dur := time.Since(start)
        nlog.L().Info("http.request",
            zap.String("method", c.Request.Method),
            zap.String("path", c.Request.URL.Path),
            zap.Int("status", c.Writer.Status()),
            zap.Int64("duration_ms", dur.Milliseconds()),
            zap.String("client_ip", c.ClientIP()),
        )
    }
}

