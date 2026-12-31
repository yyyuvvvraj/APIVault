import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { SourceKind, VerificationStatus } from "@/generated/prisma/client";
import { AdminAttestationForm } from "@/components/admin-attestation-form";
import { requireSourceReviewer } from "@/lib/admin-auth";
import { getPrisma } from "@/lib/db";
import { getApiReviewReadiness } from "@/lib/catalogue/review-readiness";
import {
  ATTESTABLE_STATUSES, ATTESTATION_BATCH_LIMIT, encodeAttestationSelection, getAttestationTarget,
} from "@/lib/catalogue/source-attestation";

export const metadata = { title: "Verification queue" };

type PageProps = { searchParams: Promise<{ view?: string; page?: string }> };

const statusLabel: Record<string, string> = {
  PENDING_REVIEW: "Pending review",
  UNVERIFIED: "Unverified",
  STALE: "Stale",
};

const queueWhere: Prisma.ApiWhereInput = { verificationStatus: { in: ATTESTABLE_STATUSES } };
const needsAttestationWhere: Prisma.ApiWhereInput = {
  ...queueWhere,
  OR: [
    { sources: { none: { isOfficial: true, sourceKind: SourceKind.OFFICIAL_HOMEPAGE } } },
    { sources: { none: { isOfficial: true, sourceKind: SourceKind.DOCUMENTATION } } },
  ],
};

export default async function AdminVerificationQueuePage({ searchParams }: PageProps) {
  const { isAdmin } = await requireSourceReviewer();
  const params = await searchParams;
  const view = params.view === "attest" ? "attest" : "all";
  const where = view === "attest" ? needsAttestationWhere : queueWhere;
  const prisma = getPrisma();

  const [grouped, queueTotal, needsAttestation] = await Promise.all([
    prisma.api.groupBy({ by: ["verificationStatus"], where: queueWhere, _count: { _all: true } }),
    prisma.api.count({ where: queueWhere }),
    prisma.api.count({ where: needsAttestationWhere }),
  ]);
  const countFor = (status: VerificationStatus) =>
    grouped.find((item) => item.verificationStatus === status)?._count._all ?? 0;

  const total = view === "attest" ? needsAttestation : queueTotal;
  const pageCount = Math.max(1, Math.ceil(total / ATTESTATION_BATCH_LIMIT));
  const requestedPage = /^\d{1,6}$/.test(params.page ?? "") ? Number(params.page) : 1;
  const page = Math.min(Math.max(requestedPage, 1), pageCount);

  const apis = await prisma.api.findMany({
    where,
    include: {
      provider: { select: { name: true } },
      categories: { select: { categoryId: true } },
      authMethods: { select: { method: true } },
      sources: { select: { id: true, sourceKind: true, url: true, isOfficial: true, checkedAt: true } },
    },
    orderBy: [{ verificationStatus: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    skip: (page - 1) * ATTESTATION_BATCH_LIMIT,
    take: ATTESTATION_BATCH_LIMIT,
  });

  const pageHref = (target: number) => `/admin/review-queue?view=${view}&page=${target}`;
  const tabClass = (active: boolean) =>
    `rounded-lg px-3 py-2 text-xs font-bold ${active ? "bg-white/10 text-white" : "text-slate-400 hover:text-white"}`;

  return (
    <>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-rose-400">Workspace / Review</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-white">Verification queue</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">Review catalogue evidence before an API becomes publicly discoverable. Only ACTIVE + VERIFIED records are exposed by public endpoints.</p>
        </div>
        {isAdmin && <Link href="/admin/apis" className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/[0.08]">All catalogue records ↗</Link>}
      </header>

      <section aria-label="Verification queue counts" className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.04] p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">Needs source attestation</p><p className="mt-2 text-2xl font-black text-white">{needsAttestation}</p></div>
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Pending review</p><p className="mt-2 text-2xl font-black text-white">{countFor(VerificationStatus.PENDING_REVIEW)}</p></div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#10151e] p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Unverified</p><p className="mt-2 text-2xl font-black text-white">{countFor(VerificationStatus.UNVERIFIED)}</p></div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#10151e] p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Stale</p><p className="mt-2 text-2xl font-black text-white">{countFor(VerificationStatus.STALE)}</p></div>
      </section>

      <nav aria-label="Queue view" className="mb-4 flex gap-1">
        <Link href="/admin/review-queue" aria-current={view === "all" ? "page" : undefined} className={tabClass(view === "all")}>All records</Link>
        <Link href="/admin/review-queue?view=attest" aria-current={view === "attest" ? "page" : undefined} className={tabClass(view === "attest")}>Needs attestation</Link>
      </nav>

      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#10151e]">
        <div className="border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-sm font-extrabold text-white">Records requiring verification ({total})</h2>
          <p className="mt-1 text-xs text-slate-500">Open each homepage and documentation link. Select the APIs whose links belong to the named provider, then attest them together.</p>
        </div>
        {apis.length ? (
          <AdminAttestationForm key={`${view}-${page}`}>
            <div className="divide-y divide-white/[0.06]">
              {apis.map((api) => {
                const review = getApiReviewReadiness(api);
                const target = getAttestationTarget(api);
                return (
                  <article key={api.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4 transition hover:bg-white/[0.025]">
                    <div className="flex min-w-0 flex-1 gap-4">
                      {target.state === "ready" ? (
                        <input
                          type="checkbox"
                          name="selection"
                          value={encodeAttestationSelection({ apiId: api.id, ...target })}
                          aria-label={`Select ${api.name}`}
                          className="mt-1 h-4 w-4 shrink-0"
                        />
                      ) : <span aria-hidden="true" className="w-4 shrink-0"/>}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-100">{api.name}</h3>
                          <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-amber-300">{statusLabel[api.verificationStatus]}</span>
                          {target.state === "attested" && <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-300">Sources attested</span>}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{api.provider.name} · /{api.slug} · {api.status}</p>
                        <p className="mt-1 text-xs text-slate-400">{api.summary}</p>
                        <p className="mt-2 break-all text-xs"><span className="text-slate-500">Homepage: </span><a href={api.homepageUrl} target="_blank" rel="noreferrer" className="font-semibold text-cyan-300 hover:underline">{api.homepageUrl}</a></p>
                        {api.documentationUrl && <p className="mt-1 break-all text-xs"><span className="text-slate-500">Docs: </span><a href={api.documentationUrl} target="_blank" rel="noreferrer" className="font-semibold text-cyan-300 hover:underline">{api.documentationUrl}</a></p>}
                        {target.state === "blocked" && <p className="mt-2 text-xs text-amber-300">Cannot be attested here: {target.reason}.</p>}
                        {review.gaps.length > 0 ? <p className="mt-2 text-xs leading-5 text-amber-300">Evidence gaps: {review.gaps.join(" · ")}</p> : <p className="mt-2 text-xs text-emerald-300">Baseline evidence coverage complete</p>}
                      </div>
                    </div>
                    {isAdmin && <Link href={`/admin/apis/${api.slug}/review`} className="rounded-lg border border-cyan-400/20 px-3 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-400/10">Inspect evidence →</Link>}
                  </article>
                );
              })}
            </div>
          </AdminAttestationForm>
        ) : (
          <div className="px-5 py-14 text-center">
            <p className="text-sm font-bold text-slate-200">The verification queue is clear.</p>
            <p className="mt-2 text-xs text-slate-500">New and updated catalogue records will appear here until reviewed.</p>
          </div>
        )}
      </section>

      {pageCount > 1 && (
        <nav aria-label="Queue pages" className="mt-4 flex items-center justify-between text-xs font-bold text-slate-300">
          {page > 1 ? <Link href={pageHref(page - 1)}>← Previous</Link> : <span/>}
          <span className="text-slate-500">Page {page} of {pageCount}</span>
          {page < pageCount ? <Link href={pageHref(page + 1)}>Next →</Link> : <span/>}
        </nav>
      )}
    </>
  );
}
