import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const revalidate = 300;

const PAGES: Record<string, { title: string; body: React.ReactNode }> = {
  "size-guide": {
    title: "Size guide",
    body: (
      <>
        <p>Every product page lists the <b>actual garment measurements</b> for each size, measured flat on the real item, plus the model&apos;s height and the size they wear. Compare those numbers with a piece you already own and love.</p>
        <h2>How to measure a garment you own</h2>
        <ul>
          <li><b>Chest:</b> lay the top flat and measure straight across from armpit to armpit.</li>
          <li><b>Length:</b> from the highest point of the shoulder down to the hem.</li>
          <li><b>Waist (trousers):</b> measure across the waistband and double it.</li>
          <li><b>Inseam:</b> from the crotch seam down to the hem.</li>
        </ul>
        <h2>General tops guide (body chest, cm)</h2>
        <table><thead><tr><th>Size</th><th>S</th><th>M</th><th>L</th><th>XL</th><th>XXL</th></tr></thead>
          <tbody><tr><td>Chest</td><td>86–91</td><td>94–99</td><td>102–107</td><td>110–115</td><td>118–123</td></tr></tbody></table>
        <p>Oversized styles are cut roomy on purpose — size down for a regular fit. Unsure? <a href="/pages/contact">Message us</a> with your height and usual size.</p>
      </>
    ),
  },
};

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  return { title: PAGES[slug]?.title ?? "Help" };
}

export default async function HelpPage({ params }: { params: Params }) {
  const { slug } = await params;
  const page = PAGES[slug];
  if (!page) notFound();
  const body = page.body;
  return (
    <article className="container-x max-w-3xl py-14 [&_a]:underline [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_li]:mt-2 [&_p]:mt-4 [&_p]:leading-relaxed [&_table]:mt-6 [&_table]:w-full [&_table]:text-sm [&_td]:border-b [&_td]:border-line [&_td]:py-3 [&_td]:pr-3 [&_th]:border-b [&_th]:border-ink [&_th]:py-2 [&_th]:text-left [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5">
      <h1 className="h-display text-4xl">{page.title}</h1>
      {body}
    </article>
  );
}
