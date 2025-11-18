package api

import "github.com/gin-gonic/gin"

func JSONError(c *gin.Context, code int, msg string) { c.JSON(code, gin.H{"code": code, "message": msg}) }
