// The product pages, laid out like openai.com/codex: a hero with the product's
// figure over a moving line field, alternating feature rows each with its own
// patent figure, the product on real screens, recent changes, the details, and a
// closing band. Copy says what each thing does; numbers are real.
import type { FieldKind } from "@/components/plot/fields";
import type { FigId } from "@/components/plot/registry";
import type { Platform } from "@/lib/platform";
import type { Media } from "@/lib/work";

// platform: a desktop download. A visitor on that platform gets it as the one
// button and the other platforms as quiet links (lib/platform.ts).
export type Action = { label: string; href: string; external?: boolean; platform?: Platform };

// A screenshot shown the way openai.com shows product UI in cards: one region at
// about its real size, bleeding off the card's edges. scale = CSS px per source
// px; focus = the point of the source (fractions) placed at `at` in the card.
// panel: show only this part of the source [x0, y0, x1, y1] (fractions) as a
// floating panel, centred on `at`, like the menus Codex floats on its cards.
// bleed: the panel starts at `at` and runs off the card's right edge.
export type Crop = { scale: number; focus: [number, number]; at?: [number, number]; round?: number; panel?: [number, number, number, number]; bleed?: boolean };
export type ScreenCard = { title: string; media?: Media; crop?: Crop; fig?: FigId; action?: Action };

export type ProductPage = {
  slug: string;
  field: FieldKind;
  title: string; // the hero's one line
  sub: string;
  actions: Action[]; // first is primary
  runsOn: { caption: string; names: string[] };
  hero: FigId;
  card: FigId; // the product's tile on the home page
  featuresTitle: string;
  features: { id: string; heading: string; body: string; fig: FigId }[];
  screens: { title: string; sub: string; cards: ScreenCard[] };
  close: { title: string; sub: string; actions: Action[] };
};

const img = (src: string, alt: string, w: number, h: number, pos?: string): Media => ({ src, alt, w, h, pos });

export const pages: Record<string, ProductPage> = {
  volumes: {
    slug: "volumes",
    field: "harmonograph",
    title: "Listen and read with Volumes",
    sub: "Music, audiobooks and books from Athion's library, with your place kept on every device.",
    actions: [
      { label: "Download for Mac", href: "/download/volumes/mac" },
      { label: "Download for Windows", href: "/download/volumes/windows" },
    ],
    runsOn: { caption: "On every screen you own", names: ["iPhone", "iPad", "Mac", "Windows"] },
    hero: "devices",
    card: "volumesCover",
    featuresTitle: "Made for a library you care about",
    features: [
      {
        id: "music",
        heading: "Hear the original",
        body: "Albums play from the original files, in full quality, on every device. Volumes doesn't just say so: tap the badge and it shows the file the server measured, the samples your iPhone checked against it, and the path to your headphones. Anything that only claims to be hi-res gets flagged.",
        fig: "signal",
      },
      {
        id: "audiobooks",
        heading: "Your place, everywhere",
        body: "Music, audiobooks, books and 1,615 nights of late-night radio live in one app, and your place in all of it follows you. Stop a chapter on your phone, open the iPad or the desktop, and it carries on from the same place. The device you touched last is the one in charge.",
        fig: "radio",
      },
      {
        id: "read-along",
        heading: "Books as they were made",
        body: "Books open in their own typography, with real page turns. Read-along pairs the page with the professional narration, highlighting the sentence as it is spoken and turning the page for you. There is no text-to-speech anywhere: it is a real narrator or nothing.",
        fig: "readalong",
      },
    ],
    screens: {
      title: "The same library everywhere",
      sub: "Start a book on the phone, pick it up on the desktop. The device you touched last is the one in charge.",
      cards: [
        { title: "iPhone", media: img("/work/volumes/iphone-nowplaying", "Volumes playing an album on iPhone", 660, 1434), crop: { scale: 0.46, focus: [0.5, 0], at: [0.5, 0.07], round: 34 }, action: { label: "Ask for TestFlight", href: "/contact" } },
        { title: "iPad", media: img("/work/volumes/ipad-home", "Volumes on iPad", 1032, 1376), crop: { scale: 0.55, focus: [0, 0], panel: [0, 0, 0.75, 0.33], at: [0.08, 0.52], bleed: true, round: 14 }, action: { label: "Ask for TestFlight", href: "/contact" } },
        { title: "Mac", media: img("/work/volumes/desk-music-home", "Volumes music home on the desktop", 1440, 900), crop: { scale: 0.7, focus: [0, 0], panel: [0.1, 0.055, 0.62, 0.44], at: [0.08, 0.52], bleed: true, round: 12 }, action: { label: "Download for Mac", href: "/download/volumes/mac" } },
        { title: "Windows", media: img("/work/volumes/desk-readalong", "A book with read-along on the desktop", 1440, 900), crop: { scale: 0.85, focus: [0, 0], panel: [0.045, 0.64, 0.47, 0.8], at: [0.08, 0.52], bleed: true, round: 10 }, action: { label: "Download for Windows", href: "/download/volumes/windows" } },
      ],
    },
    close: {
      title: "Start listening with Volumes",
      sub: "Sign in with your Athion account on any device.",
      actions: [
        { label: "Download for Mac", href: "/download/volumes/mac" },
        { label: "Download for Windows", href: "/download/volumes/windows" },
      ],
    },
  },
  prime: {
    slug: "prime",
    field: "guilloche",
    title: "Watch the library with Prime",
    sub: "Films and shows from Athion's library, on Apple TV and the web, in the quality they were made.",
    actions: [
      { label: "Watch on the web", href: "https://prime.athion.me", external: true },
      { label: "Activate a TV", href: "/activate" },
    ],
    runsOn: { caption: "On the big screen and the small one", names: ["Apple TV", "Web"] },
    hero: "livingRoom",
    card: "primeCard",
    featuresTitle: "A television app that stays out of the way",
    features: [
      {
        id: "playback",
        heading: "The picture as it was made",
        body: "Whenever your connection can carry it, films play from the original file with nothing re-encoded: full resolution, HDR and Dolby Vision as mastered. Prime checks what your TV can decode, picks the stream that keeps the original picture, and tells you when that is exactly what you are seeing.",
        fig: "stream",
      },
      {
        id: "sign-in",
        heading: "Nothing to set up",
        body: "Your Athion account is the only thing you need. A new TV signs in with a short code from your phone and renews itself from then on, so there are no passwords to type with a remote and nothing to maintain.",
        fig: "activate",
      },
      {
        id: "web",
        heading: "Wherever you are watching",
        body: "The same library and the same account on the Apple TV and in any browser at prime.athion.me. What you were watching waits for you on both, at the minute you left it.",
        fig: "web",
      },
    ],
    screens: {
      title: "Where you watch",
      sub: "The same account on the TV and in the browser, and what you were watching waits on both.",
      cards: [
        { title: "Apple TV", media: img("/work/prime/cover", "The Prime home screen on Apple TV", 1280, 720), crop: { scale: 0.85, focus: [0.06, 0.28], at: [0.1, 0.18] }, action: { label: "Activate a TV", href: "/activate" } },
        { title: "Web", fig: "webPlayer", action: { label: "Open prime.athion.me", href: "https://prime.athion.me", external: true } },
      ],
    },
    close: {
      title: "Press play",
      sub: "Your Athion account signs in on the TV and in the browser.",
      actions: [
        { label: "Watch on the web", href: "https://prime.athion.me", external: true },
        { label: "Activate a TV", href: "/activate" },
      ],
    },
  },
  flux: {
    slug: "flux",
    field: "ink",
    title: "Talk it over in Flux",
    sub: "Group chat with voice rooms, screen sharing, and messages only the two of you can read.",
    actions: [
      { label: "Download for Mac", href: "/download/flux/mac", platform: "mac" },
      { label: "Download for Windows", href: "/download/flux/windows", platform: "windows" },
    ],
    runsOn: { caption: "Built for", names: ["Mac", "Windows"] },
    hero: "fluxapp",
    card: "headset",
    featuresTitle: "Better than the app it replaces",
    features: [
      {
        id: "performance",
        heading: "A fraction of Discord's weight",
        body: "Flux is a native Rust app with the web only for its interface, not a copy of Chrome. Measured on the same Mac, both open, signed in and idle: Discord used 631 to 746 MB of memory across seven processes and up to 3% of the CPU; Flux used 151 to 155 MB and none. On disk, Discord takes 768 MB; Flux takes 31.",
        fig: "fluxPerf",
      },
      {
        id: "voice",
        heading: "Voice that sounds like you're in the room",
        body: "Calls run through Flux's own audio engine, with noise suppression that takes the room out of your voice, a volume for each person, and screen sharing up to 1080p at 240 frames a second, or lossless. Anyone in a call can start music that stays in sync for everyone.",
        fig: "voiceRoom",
      },
      {
        id: "encryption",
        heading: "Private by design",
        body: "Flux runs on Athion's own servers, not a company's cloud. Your keys are made on your device and never leave it: your direct messages are end-to-end encrypted, and everyone in a call sees the same code to compare, so even the server carrying your voice can't hear it.",
        fig: "keys",
      },
    ],
    screens: {
      title: "Inside Flux",
      sub: "Servers and channels, voice rooms, search across everything, and settings that are yours.",
      cards: [
        { title: "Channels", media: img("/work/flux/chat", "A Flux server with the general channel open", 1600, 1000), crop: { scale: 0.62, focus: [0, 0], at: [0.08, 0.1] } },
        { title: "Voice rooms", media: img("/work/flux/voice", "A Flux voice room", 1600, 1000), crop: { scale: 0.62, focus: [0, 0], panel: [0.385, 0.41, 0.8, 0.6], at: [0.08, 0.5], bleed: true, round: 14 } },
        { title: "Search", media: img("/work/flux/search", "Searching a Flux server", 1600, 1000), crop: { scale: 0.6, focus: [0, 0], panel: [0.19, 0.02, 0.62, 0.37], at: [0.08, 0.52], bleed: true, round: 12 } },
        { title: "Settings", media: img("/work/flux/settings", "Flux appearance settings", 1600, 1000), crop: { scale: 0.75, focus: [0, 0], panel: [0.155, 0.035, 0.52, 0.29], at: [0.08, 0.5], bleed: true, round: 12 } },
      ],
    },
    close: {
      title: "Get Flux",
      sub: "Sign in with your Athion account on Mac or Windows.",
      actions: [
        { label: "Download for Mac", href: "/download/flux/mac", platform: "mac" },
        { label: "Download for Windows", href: "/download/flux/windows", platform: "windows" },
      ],
    },
  },
  homelab: {
    slug: "homelab",
    field: "contours",
    title: "Everything, in house",
    sub: "Every app, library and account on Athion runs on Athion's own hardware. No cloud provider in between, and nothing of yours on someone else's servers.",
    actions: [
      { label: "Service status", href: "https://status.athion.me", external: true },
    ],
    runsOn: { caption: "What runs on it", names: ["Volumes", "Prime", "Flux", "athion.me"] },
    hero: "cabinet",
    card: "house",
    featuresTitle: "Why we host it ourselves",
    features: [
      {
        id: "services",
        heading: "Your data stays yours",
        body: "Your account, what you listen to and watch, your place in every book and your messages live on Athion's own drives, not in a provider's data centre under their terms. There are no ads and nobody mining your history, and it is yours alone: no other member sees it.",
        fig: "containers",
      },
      {
        id: "network",
        heading: "Originals, not compromises",
        body: "Cloud storage and bandwidth are billed by the gigabyte, which is why streaming services compress. Athion's drives and network are its own, so albums stay lossless and films stay as the full original files, with nothing squeezed to save on a bill.",
        fig: "network",
      },
      {
        id: "overview",
        heading: "Nothing in between",
        body: "When you open Athion, your request goes straight to Athion's own server, which answers it with its own certificates. No proxy, CDN or hosting company sits in the middle seeing your traffic.",
        fig: "path",
      },
    ],
    screens: {
      title: "Watch it run",
      sub: "Whether everything is up is shown live, for anyone to check.",
      cards: [
        { title: "Status", media: img("/work/homelab/status-live", "The Athion status page", 2400, 1599), crop: { scale: 0.5, focus: [0.06, 0.3], at: [0.08, 0.16] }, action: { label: "status.athion.me", href: "https://status.athion.me", external: true } },
        { title: "The rack", media: img("/work/homelab/rack-lines", "Athion's rack, drawn in line", 1968, 1560), crop: { scale: 0.55, focus: [0.48, 0.42], at: [0.5, 0.5] },  },
      ],
    },
    close: {
      title: "Everything here runs on it",
      sub: "Every page, library and sign-in on Athion is answered from Athion's own rack.",
      actions: [{ label: "Service status", href: "https://status.athion.me", external: true }],
    },
  },
};
