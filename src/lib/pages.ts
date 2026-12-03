// The product pages, laid out like openai.com/codex: a hero with the product's
// figure over a moving line field, alternating feature rows each with its own
// patent figure, the product on real screens, recent changes, the details, and a
// closing band. Copy says what each thing does; numbers are real.
import type { FieldKind } from "@/components/plot/fields";
import type { FigId } from "@/components/plot/registry";
import type { Media } from "@/lib/work";

export type Action = { label: string; href: string; external?: boolean };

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
    sub: "Music, audiobooks and books from the home library, with your place kept on every device.",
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
        heading: "Music that shows its work",
        body: "Albums play from the original files, not a re-encoded stream. Tap the quality badge and Volumes shows what you are hearing: the server measures the file, the phone checks that the samples arriving are the same ones on disk, and anything that only claims to be high resolution is flagged.",
        fig: "signal",
      },
      {
        id: "audiobooks",
        heading: "Audiobooks, and 1,615 nights of radio",
        body: "Audiobooks come from Audiobookshelf, and your place in every book follows you between phone, iPad and desktop. Long-running shows live in the same place: the Art Bell archive sits in Books as ordinary shows you can browse by year.",
        fig: "radio",
      },
      {
        id: "read-along",
        heading: "Books that read along",
        body: "Read-along plays the professional narration while the page highlights the sentence being spoken and turns itself. There is no text-to-speech anywhere: it is a real narrator or nothing.",
        fig: "readalong",
      },
      {
        id: "reader",
        heading: "The book as it was set",
        body: "On iPad, Volumes opens the book itself: its own typography, chapter openings and running heads, a two-page spread in landscape, and pages that curl like paper.",
        fig: "reader",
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
    sub: "Films and shows from the rack on Apple TV and the web, in the quality they were made.",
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
        id: "sign-in",
        heading: "Sign in with a code",
        body: "Nobody types a password with a remote. The TV shows a short code; you open athion.me/activate on your phone, sign in, and enter it. The TV signs itself in and renews quietly from then on.",
        fig: "activate",
      },
      {
        id: "playback",
        heading: "The original, at home",
        body: "At home the TV plays remuxes straight from the server with no transcoding. Away from home it asks for a stream the connection can carry. HDR and Dolby Vision play as mastered: Prime checks what the TV can decode and keeps the original picture.",
        fig: "stream",
      },
      {
        id: "web",
        heading: "On the web too",
        body: "prime.athion.me is the same library in a browser, built with React and the Jellyfin SDK, with the same sign-in.",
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
    actions: [{ label: "See how it worked", href: "#features" }],
    runsOn: { caption: "Built for", names: ["Mac", "Windows", "iPhone"] },
    hero: "fluxapp",
    card: "headset",
    featuresTitle: "Built over five weeks in early 2026",
    features: [
      {
        id: "encryption",
        heading: "Keys that never leave your device",
        body: "Each person's key pair is made on their own device and the private half never leaves it. Direct messages are end-to-end encrypted, and a call shows a code everyone in it can compare: only the people in the room hold its keys, and the server passes the audio along without being able to hear it.",
        fig: "keys",
      },
      {
        id: "voice",
        heading: "Voice without the room",
        body: "Calls run on LiveKit with noise suppression that takes the room out of your voice, per-person volume, and screen sharing up to 1080p at 60 frames a second. Anyone in a room can start a shared Spotify session that stays in sync for everyone.",
        fig: "voiceRoom",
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
      title: "Flux is archived",
      sub: "The code and its history stay.",
      actions: [{ label: "Back to the collection", href: "/" }],
    },
  },
  homelab: {
    slug: "homelab",
    field: "contours",
    title: "The rack that runs Athion",
    sub: "One 42U cabinet in the house: the server, network and power behind every service on this site.",
    actions: [
      { label: "Service status", href: "https://status.athion.me", external: true },
      { label: "Rack plan", href: "/rack" },
    ],
    runsOn: { caption: "Built on", names: ["Proxmox", "UniFi", "Caddy", "Jellyfin"] },
    hero: "cabinet",
    card: "house",
    featuresTitle: "Nothing in front of it",
    features: [
      {
        id: "overview",
        heading: "Straight from the rack",
        body: "athion.me left Vercel for the rack on April 26, 2026. Since September 23 nothing sits in front of it: requests come straight to the house and are answered by a web server on the rack with its own certificates.",
        fig: "path",
      },
      {
        id: "network",
        heading: "The network",
        body: "A UniFi Dream Machine Pro, a Pro Max 24 PoE switch and the cable modem stacked under a 24-port patch panel, with a U7 Pro access point on the ceiling above. Every cable was planned in 3D first, with the speed it carries and the port it lands on.",
        fig: "network",
      },
      {
        id: "services",
        heading: "What runs on it",
        body: "Proxmox splits the server into small containers, one per job: the website, its database, Jellyfin, Audiobookshelf, the Volumes server, a build machine and a Git server.",
        fig: "containers",
      },
      {
        id: "wifi",
        heading: "Wi-Fi from the ceiling",
        body: "A U7 Pro access point, 206 millimetres across, hangs from the ceiling above the rack.",
        fig: "ceiling",
      },
    ],
    screens: {
      title: "Watch it run",
      sub: "Whether the public services are up is shown live, and the rack plan keeps every cable on record.",
      cards: [
        { title: "Status", media: img("/work/homelab/status-live", "The Athion status page", 2400, 1599), crop: { scale: 0.5, focus: [0.06, 0.3], at: [0.08, 0.16] }, action: { label: "status.athion.me", href: "https://status.athion.me", external: true } },
        { title: "Rack plan", media: img("/work/homelab/rack-lines", "The rack plan's 3D view, drawn in line", 1968, 1560), crop: { scale: 0.55, focus: [0.48, 0.42], at: [0.5, 0.5] }, action: { label: "Open the plan", href: "/rack" } },
      ],
    },
    close: {
      title: "Everything here runs on it",
      sub: "Every page, library and sign-in on Athion is answered from this rack.",
      actions: [{ label: "Service status", href: "https://status.athion.me", external: true }],
    },
  },
};
