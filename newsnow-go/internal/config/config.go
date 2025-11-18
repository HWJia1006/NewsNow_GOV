package config

import (
	"os"

	"github.com/spf13/viper"
	"gopkg.in/yaml.v3"
)

type AppConfig struct {
	Port                  int
	Version               string
	LogLevel              string
	LogFile               string
	Debug                 bool
	DBDSN                 string
	// 数据库连接池配置
	DBMaxOpenConns        int           `json:"db_max_open_conns"`
	DBMaxIdleConns        int           `json:"db_max_idle_conns"`
	DBConnMaxLifetime     string        `json:"db_conn_max_lifetime"`
	DBConnMaxIdleTime     string        `json:"db_conn_max_idle_time"`
	CacheTTLMillis        int64
	IntervalDefaultMillis int64
	Mode                  string
	EnableCache           bool   // 是否启用缓存
	InitTable             bool   // 是否初始化数据库表
}

var c AppConfig

func Load() (AppConfig, error) {
	viper.SetDefault("NEWSNOW_PORT", 8080)
	viper.SetDefault("NEWSNOW_VERSION", "1.0.0")
	viper.SetDefault("NEWSNOW_LOG_LEVEL", "info")
	viper.SetDefault("NEWSNOW_LOG_FILE", "")
	viper.SetDefault("NEWSNOW_DEBUG", false)
	viper.SetDefault("NEWSNOW_DB_DSN", "")
	// 数据库连接池配置默认值
	viper.SetDefault("NEWSNOW_DB_MAX_OPEN_CONNS", 25)
	viper.SetDefault("NEWSNOW_DB_MAX_IDLE_CONNS", 5)
	viper.SetDefault("NEWSNOW_DB_CONN_MAX_LIFETIME", "5m")
	viper.SetDefault("NEWSNOW_DB_CONN_MAX_IDLE_TIME", "1m")
	viper.SetDefault("NEWSNOW_CACHE_TTL_MS", int64(1800000)) // 30分钟 = 1800000毫秒
	viper.SetDefault("NEWSNOW_INTERVAL_DEFAULT_MS", int64(600000)) // 10分钟间隔
	viper.SetDefault("NEWSNOW_MODE", "prod")
	viper.SetDefault("NEWSNOW_ENABLE_CACHE", true) // 默认启用缓存
	viper.SetDefault("NEWSNOW_INIT_TABLE", false)  // 首次运行需要设置为true
	viper.AutomaticEnv()
	c = AppConfig{
		Port:                  viper.GetInt("NEWSNOW_PORT"),
		Version:               viper.GetString("NEWSNOW_VERSION"),
		LogLevel:              viper.GetString("NEWSNOW_LOG_LEVEL"),
		LogFile:               viper.GetString("NEWSNOW_LOG_FILE"),
		Debug:                 viper.GetBool("NEWSNOW_DEBUG"),
		DBDSN:                 viper.GetString("NEWSNOW_DB_DSN"),
		DBMaxOpenConns:        viper.GetInt("NEWSNOW_DB_MAX_OPEN_CONNS"),
		DBMaxIdleConns:        viper.GetInt("NEWSNOW_DB_MAX_IDLE_CONNS"),
		DBConnMaxLifetime:     viper.GetString("NEWSNOW_DB_CONN_MAX_LIFETIME"),
		DBConnMaxIdleTime:     viper.GetString("NEWSNOW_DB_CONN_MAX_IDLE_TIME"),
		CacheTTLMillis:        viper.GetInt64("NEWSNOW_CACHE_TTL_MS"),
		IntervalDefaultMillis: viper.GetInt64("NEWSNOW_INTERVAL_DEFAULT_MS"),
		Mode:                  viper.GetString("NEWSNOW_MODE"),
		EnableCache:           viper.GetBool("NEWSNOW_ENABLE_CACHE"),
		InitTable:             viper.GetBool("NEWSNOW_INIT_TABLE"),
	}
	return c, nil
}

func Get() AppConfig { return c }

func LoadFromFile(path string) (AppConfig, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return c, err
	}
	var fc struct {
		Port                  int    `yaml:"port"`
		Version               string `yaml:"version"`
		LogLevel              string `yaml:"logLevel"`
		LogFile               string `yaml:"logFile"`
		Debug                 bool   `yaml:"debug"`
		DBDSN                 string `yaml:"dbDSN"`
		DBMaxOpenConns        int    `yaml:"dbMaxOpenConns"`
		DBMaxIdleConns        int    `yaml:"dbMaxIdleConns"`
		DBConnMaxLifetime     string `yaml:"dbConnMaxLifetime"`
		DBConnMaxIdleTime     string `yaml:"dbConnMaxIdleTime"`
		CacheTTLMillis        int64  `yaml:"cacheTTLMillis"`
		IntervalDefaultMillis int64  `yaml:"intervalDefaultMillis"`
		Mode                  string `yaml:"mode"`
		EnableCache           bool   `yaml:"enableCache"`
		InitTable             bool   `yaml:"initTable"`
	}
	if err := yaml.Unmarshal(b, &fc); err != nil {
		return c, err
	}
	c = AppConfig{
		Port:                  fc.Port,
		Version:               fc.Version,
		LogLevel:              fc.LogLevel,
		LogFile:               fc.LogFile,
		Debug:                 fc.Debug,
		DBDSN:                 fc.DBDSN,
		DBMaxOpenConns:        fc.DBMaxOpenConns,
		DBMaxIdleConns:        fc.DBMaxIdleConns,
		DBConnMaxLifetime:     fc.DBConnMaxLifetime,
		DBConnMaxIdleTime:     fc.DBConnMaxIdleTime,
		CacheTTLMillis:        fc.CacheTTLMillis,
		IntervalDefaultMillis: fc.IntervalDefaultMillis,
		Mode:                  fc.Mode,
		EnableCache:           fc.EnableCache,
		InitTable:             fc.InitTable,
	}
	return c, nil
}
