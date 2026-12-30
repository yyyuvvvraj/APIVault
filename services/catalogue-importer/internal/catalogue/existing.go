package catalogue

import (
	"context"
	"fmt"
	"net/url"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

// homepageHost identifies a provider site regardless of a leading "www.".
func homepageHost(raw string) string {
	parsed, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	return strings.TrimPrefix(strings.ToLower(strings.TrimSuffix(parsed.Hostname(), ".")), "www.")
}

// withoutKnownHosts drops records whose homepage host already belongs to a
// different catalogue slug. Records keep their place when the slug matches, so
// refreshing or resuming the same import is unaffected.
func withoutKnownHosts(file File, slugsByHost map[string]map[string]bool) (File, []string) {
	kept := File{Dataset: file.Dataset}
	var skipped []string
	for _, api := range file.APIs {
		owners := slugsByHost[homepageHost(api.HomepageURL)]
		if len(owners) > 0 && !owners[api.Slug] {
			skipped = append(skipped, api.Slug)
			continue
		}
		kept.APIs = append(kept.APIs, api)
	}
	return kept, skipped
}

// SkipExistingHomepages removes discovery candidates for sites the catalogue
// already lists. Discovery slugs include the source revision, so without this a
// newer snapshot would add the same APIs again under new slugs.
func SkipExistingHomepages(ctx context.Context, pool *pgxpool.Pool, file File) (File, []string, error) {
	rows, err := pool.Query(ctx, `SELECT "slug", "homepageUrl" FROM "Api"`)
	if err != nil {
		return File{}, nil, fmt.Errorf("list existing homepages: %w", err)
	}
	defer rows.Close()
	slugsByHost := map[string]map[string]bool{}
	for rows.Next() {
		var slug, homepage string
		if err := rows.Scan(&slug, &homepage); err != nil {
			return File{}, nil, fmt.Errorf("read existing homepage: %w", err)
		}
		host := homepageHost(homepage)
		if host == "" {
			continue
		}
		if slugsByHost[host] == nil {
			slugsByHost[host] = map[string]bool{}
		}
		slugsByHost[host][slug] = true
	}
	if err := rows.Err(); err != nil {
		return File{}, nil, fmt.Errorf("list existing homepages: %w", err)
	}
	kept, skipped := withoutKnownHosts(file, slugsByHost)
	return kept, skipped, nil
}
