package main

import (
	"log"

	"github.com/egoist/mygo"
)

func main() {
	mygo.Bind(&Updates{})
	mygo.App.WhenReady(func() {
		mygo.NewWindow(mygo.WindowOptions{
			Title:    "Awesome Medicinal Chemistry",
			Width:    1360,
			Height:   880,
			StateKey: "main",
			URL:      "/",
		})
	})
	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}
