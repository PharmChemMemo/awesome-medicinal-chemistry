package main

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/egoist/mygo"
)

const repo = "PharmChemMemo/awesome-medicinal-chemistry"
const latestURL = "https://api.github.com/repos/" + repo + "/releases/latest"

type asset struct {
	Name   string
	Size   int64
	Digest string
	URL    string `json:"browser_download_url"`
}

type release struct {
	Tag        string `json:"tag_name"`
	Draft      bool
	Prerelease bool
	Assets     []asset
}

type Updates struct {
	busy    atomic.Bool
	percent atomic.Int64
	mu      sync.Mutex
}

func (u *Updates) Version() string { return mygo.App.Version() }
func (u *Updates) Percent() int    { return int(u.percent.Load()) }

func version(raw string) ([3]int, bool) {
	var out [3]int
	parts := strings.Split(strings.TrimPrefix(raw, "v"), ".")
	if len(parts) != 3 {
		return out, false
	}
	for i, part := range parts {
		n, err := strconv.Atoi(part)
		if err != nil || n < 0 || strconv.Itoa(n) != part {
			return out, false
		}
		out[i] = n
	}
	return out, true
}

func selectAsset(r release, current, platform, arch string) (string, asset, error) {
	old, ok := version(current)
	next, valid := version(r.Tag)
	if !valid || !ok || r.Draft || r.Prerelease {
		return "", asset{}, errors.New("invalid release")
	}
	for i := range next {
		if next[i] < old[i] {
			return "", asset{}, nil
		}
		if next[i] > old[i] {
			break
		}
		if i == 2 {
			return "", asset{}, nil
		}
	}
	v := strings.TrimPrefix(r.Tag, "v")
	base := "PharmChemMemo-" + v + "-"
	var names []string
	switch platform {
	case "windows":
		if arch == "amd64" {
			names = []string{base + "Windows-x64.exe", "PharmChemMemo.exe"}
		}
	case "android":
		if arch == "arm64" {
			names = []string{base + "Android-arm64.apk", base + "arm64.apk"}
		}
		names = append(names, base+"Android.apk", base+"Android-universal.apk", "PharmChemMemo-"+v+".apk")
	}
	for _, name := range names {
		for _, a := range r.Assets {
			if !strings.EqualFold(name, a.Name) {
				continue
			}
			expected := "https://github.com/" + repo + "/releases/download/" + r.Tag + "/" + a.Name
			if a.URL != expected || a.Size <= 0 || a.Size > 150<<20 || !strings.HasPrefix(a.Digest, "sha256:") || len(a.Digest) != 71 {
				return "", asset{}, errors.New("invalid release asset")
			}
			return v, a, nil
		}
	}
	return "", asset{}, errors.New("missing release asset")
}

// URLs, filenames and digests come exclusively from the project's HTTPS
// release endpoint. The webview may request only a specific newer version.
var client = http.Client{CheckRedirect: func(req *http.Request, via []*http.Request) error {
	switch req.URL.Host {
	case "github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com":
		if req.URL.Scheme == "https" && req.URL.User == nil && len(via) < 6 {
			return nil
		}
	}
	return errors.New("unexpected release redirect")
}}

func get(ctx context.Context, url string) (io.ReadCloser, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "PharmChemMemo-updater")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != http.StatusOK {
		resp.Body.Close()
		return nil, fmt.Errorf("release HTTP %d", resp.StatusCode)
	}
	return resp.Body, nil
}

func latest(ctx context.Context) (string, asset, error) {
	ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	body, err := get(ctx, latestURL)
	if err != nil {
		return "", asset{}, err
	}
	defer body.Close()
	var r release
	if err := json.NewDecoder(io.LimitReader(body, 2<<20)).Decode(&r); err != nil {
		return "", asset{}, err
	}
	return selectAsset(r, mygo.App.Version(), runtime.GOOS, runtime.GOARCH)
}

func (u *Updates) Check(ctx context.Context) (string, error) {
	v, _, err := latest(ctx)
	return v, err
}

func writeFile(dir string, write func(*os.File) error) (string, error) {
	file, err := os.CreateTemp(dir, ".pharmchemmemo-*")
	if err != nil {
		return "", err
	}
	err = write(file)
	if err == nil {
		err = file.Sync()
	}
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		os.Remove(file.Name())
		return "", err
	}
	return file.Name(), nil
}

func save(dir, name, data string) error {
	if len(data) > 8<<20 || !json.Valid([]byte(data)) {
		return errors.New("invalid snapshot")
	}
	tmp, err := writeFile(dir, func(f *os.File) error {
		_, err := f.WriteString(data)
		return err
	})
	if err != nil {
		return err
	}
	defer os.Remove(tmp)
	return os.Rename(tmp, filepath.Join(dir, name))
}

func (u *Updates) Load() (string, error) {
	u.mu.Lock()
	defer u.mu.Unlock()
	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		return "", err
	}
	for _, name := range []string{"study.json", "before-update.json"} {
		data, err := os.ReadFile(filepath.Join(dir, name))
		if err == nil && json.Valid(data) {
			return string(data), nil
		}
		if err != nil && !os.IsNotExist(err) {
			return "", err
		}
	}
	return "", nil
}

func (u *Updates) Save(data string) error {
	u.mu.Lock()
	defer u.mu.Unlock()
	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		return err
	}
	return save(dir, "study.json", data)
}

func (u *Updates) download(dst io.Writer, body io.Reader, a asset) error {
	h := sha256.New()
	dst = io.MultiWriter(dst, h)
	var extra [1]byte
	var total int64
	for total < a.Size {
		n, err := io.CopyN(dst, body, min(64<<10, a.Size-total))
		if err != nil {
			return err
		}
		total += n
		u.percent.Store(100 * total / a.Size)
	}
	if n, err := body.Read(extra[:]); n != 0 || err != io.EOF || a.Digest != fmt.Sprintf("sha256:%x", h.Sum(nil)) {
		return errors.New("release verification failed")
	}
	return nil
}

func (u *Updates) Install(ctx context.Context, wanted, snapshot string) error {
	if !u.busy.CompareAndSwap(false, true) {
		return errors.New("busy")
	}
	defer u.busy.Store(false)
	u.percent.Store(0)
	if mygo.IsDev() {
		return errors.New("development build")
	}
	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil || save(dir, "before-update.json", snapshot) != nil || u.Save(snapshot) != nil {
		return errors.New("backup")
	}
	v, a, err := latest(ctx)
	if err != nil || v == "" || v != wanted {
		return errors.New("release changed")
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()
	var exe string
	switch runtime.GOOS {
	case "windows":
		exe, err = os.Executable()
		dir = filepath.Dir(exe)
	case "android":
		err = mygo.Native("studyInstaller").Call(ctx, "cache", nil, &dir)
	default:
		return errors.ErrUnsupported
	}
	if err != nil || dir == "" {
		return errors.New("storage")
	}
	body, err := get(ctx, a.URL)
	if err != nil {
		return errors.New("download")
	}
	defer body.Close()
	tmp, err := writeFile(dir, func(f *os.File) error { return u.download(f, body, a) })
	if err != nil {
		return errors.New("download or verification")
	}
	defer os.Remove(tmp)
	if runtime.GOOS == "android" {
		if err := os.Rename(tmp, filepath.Join(dir, "study-update.apk")); err != nil {
			return err
		}
		return mygo.Native("studyInstaller").Call(ctx, "install", nil, nil)
	}
	if err := swap(exe, tmp); err != nil {
		return errors.New("replace")
	}
	mygo.App.Relaunch()
	return nil
}

// Windows permits renaming the running EXE. Keep one previous copy and
// put it back if the second rename fails. Never replace the data directory.
func swap(exe, tmp string) error {
	old := exe + ".pharmchemmemo-previous"
	if err := os.Rename(exe, old); err != nil {
		return err
	}
	if err := os.Rename(tmp, exe); err != nil {
		return errors.Join(err, os.Rename(old, exe))
	}
	return nil
}
