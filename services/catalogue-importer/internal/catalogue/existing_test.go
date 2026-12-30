package catalogue

import (
	"reflect"
	"testing"
)

func TestWithoutKnownHosts(t *testing.T) {
	file := File{APIs: []API{
		{Slug: "acme-new", HomepageURL: "https://www.Acme.test/docs"},
		{Slug: "same", HomepageURL: "https://same.test"},
		{Slug: "fresh", HomepageURL: "https://fresh.test"},
		{Slug: "sub", HomepageURL: "https://api.acme.test"},
	}}
	kept, skipped := withoutKnownHosts(file, map[string]map[string]bool{
		"acme.test": {"acme-old": true},
		"same.test": {"same": true},
	})
	var slugs []string
	for _, api := range kept.APIs {
		slugs = append(slugs, api.Slug)
	}
	if want := []string{"same", "fresh", "sub"}; !reflect.DeepEqual(slugs, want) {
		t.Fatalf("kept %v, want %v", slugs, want)
	}
	if want := []string{"acme-new"}; !reflect.DeepEqual(skipped, want) {
		t.Fatalf("skipped %v, want %v", skipped, want)
	}
}
