package middleware

import (
    "net/http"
    "os"
    "github.com/gin-gonic/gin"
)

func LatestGuard() gin.HandlerFunc {
    return func(c *gin.Context) {
        if os.Getenv("NEWSNOW_ENABLE_AUTH") != "true" { c.Next(); return }
        if c.Query("latest") == "true" {
            if c.GetHeader("Authorization") == "" { c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "forbidden"}); c.Abort(); return }
        }
        c.Next()
    }
}
