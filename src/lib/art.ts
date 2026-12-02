import type { Media } from "@/lib/work";

// Card art in openai.com's styles: key art for the featured tile, art cards for
// the side stories and the rail, and soft colour fields for the news rows.
const a = (name: string, alt: string, w: number, h: number, pos?: string): Media => ({ src: `/work/art/${name}`, alt, w, h, pos });

export const art = {
  volumesFeature: a("volumes-feature", "Volumes", 2400, 1350),
  volumesFeatureTall: a("volumes-feature-tall", "Volumes", 1600, 2000),
  volumesCard: a("volumes-card", "Volumes", 1600, 1600),
  cards: {
    prime: a("prime-card", "Prime on Apple TV", 1600, 1600),
    flux: a("flux-card", "Flux", 1600, 1600),
    homelab: a("homelab-card", "The Athion rack", 1600, 1600),
  } as Record<string, Media>,
  news: [
    a("news-1", "", 800, 800),
    a("news-2", "", 800, 800),
    a("news-3", "", 800, 800),
    a("news-4", "", 800, 800),
    a("news-5", "", 800, 800),
    a("news-6", "", 800, 800),
  ],
  inside: [
    a("inside-music", "Volumes playing an album on iPhone", 1600, 1600),
    a("inside-audiobooks", "The Volumes audiobook player on iPhone", 1600, 1600),
    a("inside-books", "The Volumes reader on iPad", 1600, 1600),
  ],
};
