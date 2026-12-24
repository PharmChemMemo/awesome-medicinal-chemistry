package main

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestReleaseSelection(t *testing.T) {
	r := release{Tag: "v1.10.0"}
	for _, suffix := range []string{"Android.apk", "Android-arm64.apk", "Windows-x64.exe"} {
		name := "PharmChemMemo-1.10.0-" + suffix
		r.Assets = append(r.Assets, asset{Name: name, Size: 4, Digest: "sha256:" + strings.Repeat("a", 64),
			URL: "https://github.com/" + repo + "/releases/download/v1.10.0/" + name})
	}
	for _, c := range []struct{ platform, arch, suffix string }{
		{"android", "arm64", "Android-arm64.apk"},
		{"android", "amd64", "Android.apk"},
		{"windows", "amd64", "Windows-x64.exe"},
	} {
		v, a, err := selectAsset(r, "1.9.1", c.platform, c.arch)
		if err != nil || v != "1.10.0" || !strings.HasSuffix(a.Name, c.suffix) {
			t.Fatalf("wrong release %v %v %v", v, a, err)
		}
	}
	for _, current := range []string{"1.10.0", "2.0.0", "1.11.0"} {
		if v, _, _ := selectAsset(r, current, "android", "arm64"); v != "" {
			t.Fatal("downgrade offered")
		}
	}
	r.Assets[2].URL = "https://example.org/update.exe"
	if _, _, err := selectAsset(r, "1.0.0", "windows", "amd64"); err == nil {
		t.Fatal("accepted external download")
	}
	r.Prerelease = true
	if v, _, _ := selectAsset(r, "1.0.0", "android", "arm64"); v != "" {
		t.Fatal("preview offered")
	}
}

func TestVerifiedDownload(t *testing.T) {
	u := new(Updates)
	a := asset{Size: 4, Digest: fmt.Sprintf("sha256:%x", sha256.Sum256([]byte("good")))}
	for _, payload := range []string{"good", "evil", "goo", "good!"} {
		var out bytes.Buffer
		err := u.download(&out, strings.NewReader(payload), a)
		if (err == nil) != (payload == "good") {
			t.Fatalf("%q: %v", payload, err)
		}
	}
}

func TestUpdateKeepsRecordsAndRestoresFailedSwap(t *testing.T) {
	dir := t.TempDir()
	old := filepath.Join(dir, "app.exe")
	next := filepath.Join(dir, "new.exe")
	data := `{"drug_cards_progress":{"a":{"status":"mastered"}}}`
	if err := save(dir, "before-update.json", data); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(old, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	if swap(old, next) == nil {
		t.Fatal("missing staged file")
	}
	if b, _ := os.ReadFile(old); string(b) != "old" {
		t.Fatal("rollback failed")
	}
	if err := os.WriteFile(next, []byte("new"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := swap(old, next); err != nil {
		t.Fatal(err)
	}
	if b, _ := os.ReadFile(old); string(b) != "new" {
		t.Fatal("replacement failed")
	}
	if b, _ := os.ReadFile(filepath.Join(dir, "before-update.json")); string(b) != data {
		t.Fatal("backup changed")
	}
}
