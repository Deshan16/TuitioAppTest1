// Package config loads settings from environment variables.
package config

import (
	"errors"
	"os"
)

type Config struct {
	DatabaseURL string
	Addr        string
}

func Load() (Config, error) {
	c := Config{DatabaseURL: os.Getenv("DATABASE_URL"), Addr: os.Getenv("HTTP_ADDR")}
	if c.DatabaseURL == "" {
		return c, errors.New("DATABASE_URL is required")
	}
	if c.Addr == "" {
		c.Addr = "127.0.0.1:8080" // local only until authentication exists
	}
	return c, nil
}
