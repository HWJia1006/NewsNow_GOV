package api

import (
    "net/http"
    "github.com/gin-gonic/gin"
    "github.com/prometheus/client_golang/prometheus/promhttp"
    "newsnow/internal/db"
)

func Metrics() gin.HandlerFunc { return gin.WrapH(promhttp.Handler()) }

func Health() gin.HandlerFunc {
    return func(c *gin.Context) {
        sqlDB, err := db.Connect()
        ok := false
        if sqlDB != nil && err == nil {
            if pingErr := sqlDB.Ping(); pingErr == nil {
                ok = true
            }
        }
        code := http.StatusOK
        if !ok { code = http.StatusServiceUnavailable }
        c.JSON(code, gin.H{"db": ok})
    }
}

// DatabaseStats 数据库统计API
func DatabaseStats() gin.HandlerFunc {
    return func(c *gin.Context) {
        stats := db.GetStats()
        c.JSON(http.StatusOK, gin.H{
            "code":    200,
            "message": "success",
            "data":    stats,
        })
    }
}

// DatabaseHealth 数据库健康检查API
func DatabaseHealth() gin.HandlerFunc {
    return func(c *gin.Context) {
        err := db.HealthCheck()
        if err != nil {
            c.JSON(http.StatusServiceUnavailable, gin.H{
                "code":    503,
                "message": "database unhealthy",
                "error":   err.Error(),
            })
            return
        }
        c.JSON(http.StatusOK, gin.H{
            "code":    200,
            "message": "database healthy",
        })
    }
}
