package main

import (
    "encoding/json"
    "fmt"
    "log"
    "newsnow/internal/config"
    "newsnow/internal/db"
    "newsnow/internal/model"
    "newsnow/internal/repo"
)

func main() {
    fmt.Println("开始迁移caches数据到news_item表...")

    // 加载配置
    cfg, err := config.Load()
    if err != nil {
        log.Fatalf("加载配置失败: %v", err)
    }

    fmt.Printf("数据库DSN: %s\n", cfg.DBDSN)

    // 连接数据库
    database, err := db.Connect()
    if err != nil {
        log.Fatalf("连接数据库失败: %v", err)
    }

    if database == nil {
        log.Fatal("数据库连接为空，请检查数据库配置")
    }

    // 执行数据库迁移
    if err := db.Migrate(database); err != nil {
        log.Fatalf("数据库迁移失败: %v", err)
    }

    // 创建仓库
    newsItemRepo := repo.NewNewsItemRepo(database)

    // 获取所有缓存数据
    var caches []model.Cache
    result := database.Find(&caches)
    if result.Error != nil {
        log.Fatalf("获取caches数据失败: %v", result.Error)
    }

    fmt.Printf("找到 %d 条缓存记录\n", len(caches))

    // 确保source表中有必要的记录
    for _, cache := range caches {
        // 检查source表中是否存在该记录
        var count int64
        database.Raw("SELECT COUNT(*) FROM source WHERE id = ?", cache.ID).Scan(&count)
        if count == 0 {
            // 插入source记录
            database.Exec("INSERT INTO source (id, name, interval_sec, created_at) VALUES (?, ?, ?, NOW())",
                cache.ID, cache.ID, 600)
            fmt.Printf("添加源记录: %s\n", cache.ID)
        } else {
            fmt.Printf("源记录已存在: %s\n", cache.ID)
        }
    }

    totalMigrated := 0
    for _, cache := range caches {
        // 解析JSON数据
        var items []model.NewsItem
        if err := json.Unmarshal(cache.Data, &items); err != nil {
            fmt.Printf("解析缓存 %s 失败: %v\n", cache.ID, err)
            continue
        }

        // 保存到news_item表
        if err := newsItemRepo.SaveItems(cache.ID, items); err != nil {
            fmt.Printf("保存源 %s 的数据到news_item表失败: %v\n", cache.ID, err)
            continue
        }

        fmt.Printf("源 %s: 迁移了 %d 条新闻项\n", cache.ID, len(items))
        totalMigrated += len(items)
    }

    fmt.Printf("迁移完成！总共迁移了 %d 条新闻项\n", totalMigrated)
}