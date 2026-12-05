import { BadgeCheck, Star } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";

export interface Rating { average: number | null; total: number; five: number; four: number; three: number; two: number; one: number; runs_small: number; true_to_size: number; runs_large: number }
export interface Review { id: string; rating: number; title: string | null; body: string | null; author_name: string; size_bought: string | null; fit: string | null; photos: string[]; verified: boolean; created_at: string }

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex", className)} aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn("size-4", value >= n - 0.25 ? "fill-spark text-spark" : value >= n - 0.75 ? "fill-spark/50 text-spark" : "text-line")} />)}
    </span>
  );
}

const FIT = { small: "Runs small", true: "True to size", large: "Runs large" } as Record<string, string>;

export function ProductReviews({ rating, reviews }: { rating: Rating | null; reviews: Review[] }) {
  const total = rating?.total ?? 0;
  const fitVotes = rating ? rating.runs_small + rating.true_to_size + rating.runs_large : 0;
  const fitLeader = rating && fitVotes ? ([["small", rating.runs_small], ["true", rating.true_to_size], ["large", rating.runs_large]] as const).reduce((a, b) => (b[1] > a[1] ? b : a)) : null;
  const photos = reviews.flatMap((r) => r.photos.map((url) => ({ url, by: r.author_name }))).slice(0, 12);
  return (
    <section id="reviews" className="mt-24 scroll-mt-24">
      <h2 className="h-display text-2xl">Reviews</h2>
      {total === 0 ? (
        <p className="mt-3 text-muted">No reviews yet. Customers who buy this piece get an email inviting them to review it.</p>
      ) : (
        <div className="mt-6 grid gap-10 lg:grid-cols-[300px_1fr]">
          <div className="space-y-5">
            <div>
              <p className="text-5xl font-bold">{rating!.average?.toFixed(1)}</p>
              <Stars value={Number(rating!.average)} className="mt-2" />
              <p className="mt-1 text-sm text-muted">{total} verified {total === 1 ? "review" : "reviews"}</p>
            </div>
            <ul className="space-y-1.5 text-sm" aria-label="Rating breakdown">
              {([5, 4, 3, 2, 1] as const).map((n) => {
                const c = rating![(["one", "two", "three", "four", "five"] as const)[n - 1]];
                return (
                  <li key={n} className="flex items-center gap-2">
                    <span className="w-10 text-muted">{n} star</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-paper"><span className="block h-full bg-spark" style={{ width: `${(c / total) * 100}%` }} /></span>
                    <span className="w-6 text-right text-muted">{c}</span>
                  </li>
                );
              })}
            </ul>
            {fitLeader && (
              <div className="rounded-xl bg-paper p-4 text-sm">
                <p className="font-semibold">Fit: {FIT[fitLeader[0]]}</p>
                <p className="text-muted">{Math.round((fitLeader[1] / fitVotes) * 100)}% of reviewers said so.</p>
              </div>
            )}
          </div>
          <div>
            {photos.length > 0 && (
              <div className="mb-8 flex gap-2 overflow-x-auto pb-2">
                {photos.map((p, i) => (
                  <a key={i} href={p.url} target="_blank" rel="noreferrer" className="shrink-0" aria-label={`Customer photo by ${p.by}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={`Customer photo by ${p.by}`} loading="lazy" className="size-24 rounded-xl object-cover" />
                  </a>
                ))}
              </div>
            )}
            <ul className="divide-y divide-line">
              {reviews.map((r) => (
                <li key={r.id} className="py-6 first:pt-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars value={r.rating} />
                    {r.title && <p className="font-semibold">{r.title}</p>}
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="font-medium text-ink">{r.author_name}</span>
                    {r.verified && <span className="inline-flex items-center gap-1 text-olive"><BadgeCheck className="size-3.5" aria-hidden />Verified buyer</span>}
                    <span>· {formatDate(r.created_at)}</span>
                    {r.size_bought && <span>· Bought size {r.size_bought}</span>}
                    {r.fit && <span>· {FIT[r.fit]}</span>}
                  </p>
                  {r.body && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink/80">{r.body}</p>}
                  {r.photos.length > 0 && (
                    <div className="mt-3 flex gap-2">
                      {r.photos.map((u) => (
                        <a key={u} href={u} target="_blank" rel="noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={u} alt={`Photo from ${r.author_name}`} loading="lazy" className="size-20 rounded-lg object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
