package middleware

import (
    "github.com/gin-gonic/gin"
    nlog "newsnow/internal/log"
    "go.uber.org/zap"
)

func ErrorHandler() gin.HandlerFunc {
    return func(c *gin.Context) {
        c.Next()
        if len(c.Errors) > 0 {
            for _, e := range c.Errors {
                nlog.L().Error("http.error", zap.String("path", c.Request.URL.Path), zap.Error(e.Err))
            }
        }
    }
}

