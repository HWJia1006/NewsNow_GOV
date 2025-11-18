package middleware

import (
    "net/http"
    "github.com/gin-gonic/gin"
)

type batchBody struct{
    IDs []string `json:"ids"`
    Sources []string `json:"sources"`
}

func ValidateBatchBody() gin.HandlerFunc {
    return func(c *gin.Context) {
        var b batchBody
        if err := c.ShouldBindJSON(&b); err != nil { c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid body"}); c.Abort(); return }
        ids := b.IDs
        if len(ids) == 0 { ids = b.Sources }
        if len(ids) == 0 { c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "missing ids"}); c.Abort(); return }
        if len(ids) > 200 { ids = ids[:200] }
        c.Set("batch_ids", ids)
        c.Next()
    }
}
