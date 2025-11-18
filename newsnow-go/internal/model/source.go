package model

type Source struct {
    ID           string `json:"id"`
    Name         string `json:"name"`
    IntervalSec  int    `json:"intervalSec"`
    Redirect     string `json:"redirect"`
}
