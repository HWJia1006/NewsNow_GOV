package handler

import "github.com/gin-gonic/gin"

func Latest(version string) gin.HandlerFunc {
    return func(c *gin.Context) {
        c.JSON(200, gin.H{"v": version})
    }
}

