import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductPageView } from "@/components/product/product-page";
import { pages } from "@/lib/pages";
import { getProject, projects, updates } from "@/lib/work";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getProject(slug), page = pages[slug];
  if (!p || !page) return {};
  return {
    title: p.name,
    description: page.sub,
    openGraph: { title: `${p.name} | Athion`, description: page.sub, images: [{ url: `${p.cover.src}.webp` }] },
  };
}

// A product page in the shape of openai.com/codex (components/product).
export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getProject(slug), page = pages[slug];
  if (!p || !page) notFound();
  const own = updates.filter((u) => u.tag.toLowerCase() === p.name.toLowerCase());
  return <ProductPageView page={page} project={p} updates={own} />;
}
