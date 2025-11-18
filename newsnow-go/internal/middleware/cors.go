package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func CORS() gin.HandlerFunc {
	return func(c *gin.Context) {
		method := c.Request.Method
		origin := c.Request.Header.Get("Origin")

		if origin == "" {
			origin = "*"
		}

		c.Header("Access-Control-Allow-Origin", origin)
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, PATCH")
		c.Header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, X-File-Name")
		c.Header("Access-Control-Expose-Headers", "Content-Length, Access-Control-Allow-Origin, Access-Control-Allow-Headers, Content-Type")
		c.Header("Access-Control-Allow-Credentials", "true")
		c.Header("Access-Control-Max-Age", "86400")

		// 处理预检请求
		if method == "OPTIONS" {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}

// 为本地开发环境配置的更宽松的CORS中间件
func CORSForDev() gin.HandlerFunc {
	return func(c *gin.Context) {
		method := c.Request.Method

		// 允许所有本地开发端口
		origin := c.Request.Header.Get("Origin")
		if origin != "" && (origin == "http://localhost:5173" ||
			origin == "http://localhost:5174" ||
			origin == "http://localhost:5175" ||
			origin == "http://localhost:5176" ||
			origin == "http://localhost:5177" ||
			origin == "http://localhost:5178" ||
			origin == "http://localhost:5179" ||
			origin == "http://localhost:5180" ||
			origin == "http://localhost:5181" ||
			origin == "http://127.0.0.1:5173" ||
			origin == "http://127.0.0.1:5174" ||
			origin == "http://127.0.0.1:5175" ||
			origin == "http://127.0.0.1:5176" ||
			origin == "http://127.0.0.1:5177" ||
			origin == "http://127.0.0.1:5178" ||
			origin == "http://127.0.0.1:5179" ||
			origin == "http://127.0.0.1:5180" ||
			origin == "http://127.0.0.1:5181") {
			c.Header("Access-Control-Allow-Origin", origin)
		} else {
			c.Header("Access-Control-Allow-Origin", "*")
		}

		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, PATCH")
		c.Header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, X-File-Name")
		c.Header("Access-Control-Expose-Headers", "Content-Length, Access-Control-Allow-Origin, Access-Control-Allow-Headers, Content-Type")
		c.Header("Access-Control-Allow-Credentials", "false")
		c.Header("Access-Control-Max-Age", "86400")

		// 处理预检请求
		if method == "OPTIONS" {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}
