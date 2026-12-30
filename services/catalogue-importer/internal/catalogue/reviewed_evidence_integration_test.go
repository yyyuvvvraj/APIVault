package catalogue

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestImportPostgresPreservesReviewedEvidence(t *testing.T) {
	databaseURL := os.Getenv("APIVAULT_TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set APIVAULT_TEST_DATABASE_URL to a migrated disposable PostgreSQL database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	id, err := newUUID()
	if err != nil {
		t.Fatal(err)
	}
	suffix := strings.ReplaceAll(id, "-", "")
	category, provider := "ev-category-"+suffix, "ev-provider-"+suffix
	defer func() {
		cleanup, done := context.WithTimeout(context.Background(), 10*time.Second)
		defer done()
		_, _ = pool.Exec(cleanup, `DELETE FROM "Api" WHERE "slug" LIKE '%' || $1`, suffix)
		_, _ = pool.Exec(cleanup, `DELETE FROM "ApiProvider" WHERE "slug" = $1`, provider)
		_, _ = pool.Exec(cleanup, `DELETE FROM "Category" WHERE "slug" = $1`, category)
	}()
	if _, err := pool.Exec(ctx, `INSERT INTO "Category" ("id","slug","name","createdAt","updatedAt") VALUES ($1::uuid,$2,'Evidence test',now(),now())`, id, category); err != nil {
		t.Fatal(err)
	}

	run := func(api API) {
		t.Helper()
		api = File{APIs: []API{api}}.Normalize().APIs[0]
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = tx.Rollback(context.Background()) }()
		if err := importAPI(ctx, tx, api, time.Now().UTC()); err != nil {
			t.Fatal(err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
	}
	state := func(slug string) (name string, official int) {
		t.Helper()
		if err := pool.QueryRow(ctx, `
			SELECT a."name", COUNT(*) FILTER (WHERE s."isOfficial")
			FROM "Api" a LEFT JOIN "ApiSource" s ON s."apiId" = a."id"
			WHERE a."slug" = $1 GROUP BY a."name"
		`, slug).Scan(&name, &official); err != nil {
			t.Fatal(err)
		}
		return name, official
	}
	candidate := func(slug, name string, official bool) API {
		api := integrationAPI(slug, name, provider, category, suffix)
		sources := append(api.Sources[:0:0], api.Sources...)
		for i := range sources {
			sources[i].IsOfficial = official
		}
		api.Sources = sources
		return api
	}

	for _, reviewed := range []struct{ label, update string }{
		{"attested", `UPDATE "ApiSource" SET "isOfficial" = true WHERE "apiId" = (SELECT "id" FROM "Api" WHERE "slug" = $1)`},
		{"verified", `UPDATE "Api" SET "verificationStatus" = 'VERIFIED' WHERE "slug" = $1`},
	} {
		slug := "ev-" + reviewed.label + "-" + suffix
		run(candidate(slug, "Reviewed name", false))
		if _, err := pool.Exec(ctx, reviewed.update, slug); err != nil {
			t.Fatal(err)
		}
		_, before := state(slug)
		run(candidate(slug, "Unreviewed name", false))
		if name, official := state(slug); name != "Reviewed name" || official != before {
			t.Fatalf("%s record was overwritten: name %q, official sources %d, want %d", reviewed.label, name, official, before)
		}
		run(candidate(slug, "Curated name", true))
		if name, official := state(slug); name != "Curated name" || official == 0 {
			t.Fatalf("%s record rejected a curated update: name %q, official sources %d", reviewed.label, name, official)
		}
	}

	slug := "ev-pending-" + suffix
	run(candidate(slug, "Old name", false))
	run(candidate(slug, "New name", false))
	if name, _ := state(slug); name != "New name" {
		t.Fatalf("unreviewed candidate was not refreshed: %q", name)
	}
}
