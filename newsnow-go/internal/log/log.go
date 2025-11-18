package log

import (
    "os"
    "strings"
    "go.uber.org/zap"
    "go.uber.org/zap/zapcore"
    "gopkg.in/natefinch/lumberjack.v2"
)

var l *zap.Logger

func Init(level string) error { return InitWithFile(level, "") }

func levelFromString(s string) zapcore.Level {
    switch strings.ToLower(s) {
    case "debug":
        return zap.DebugLevel
    case "warn":
        return zap.WarnLevel
    case "error":
        return zap.ErrorLevel
    default:
        return zap.InfoLevel
    }
}

func InitWithFile(level, file string) error {
    if file == "" {
        cfg := zap.NewProductionConfig()
        switch strings.ToLower(level) {
        case "debug":
            cfg.Level = zap.NewAtomicLevelAt(zap.DebugLevel)
        case "warn":
            cfg.Level = zap.NewAtomicLevelAt(zap.WarnLevel)
        case "error":
            cfg.Level = zap.NewAtomicLevelAt(zap.ErrorLevel)
        default:
            cfg.Level = zap.NewAtomicLevelAt(zap.InfoLevel)
        }
        var err error
        l, err = cfg.Build()
        return err
    }
    enc := zapcore.NewJSONEncoder(zap.NewProductionEncoderConfig())
    lj := &lumberjack.Logger{Filename: file, MaxSize: 50, MaxBackups: 5, MaxAge: 7, Compress: true}
    ws := zapcore.NewTee(
        zapcore.NewCore(enc, zapcore.AddSync(os.Stdout), levelFromString(level)),
        zapcore.NewCore(enc, zapcore.AddSync(lj), levelFromString(level)),
    )
    l = zap.New(ws)
    return nil
}

func L() *zap.Logger {
    if l != nil {
        return l
    }
    return zap.NewNop()
}
