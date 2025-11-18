package api

import (
    "github.com/gin-gonic/gin"
    "newsnow/internal/service"
)

func SGet(svc *service.SourceService) gin.HandlerFunc {
    return func(c *gin.Context) {
        id := c.Param("id")
        if id == "" { JSONError(c, 400, "missing id"); return }
        latest := c.Query("latest") == "true"
        res, err := svc.GetSource(id, latest)
        if err != nil {
            if err.Error() == "source not found" { JSONError(c, 404, "source not found"); return }
            JSONError(c, 502, "upstream error"); return
        }
        c.JSON(200, res)
    }
}
