// The Athion collection: every project shown on athion.me, and the updates that
// fill the homepage. Images live in public/work/<slug>/<name>.webp with an
// 800px sibling (<name>-800.webp). Facts come from each project's own repo.

export type MediaFit = "cover" | "device" | "icon";

export type Media = {
  src: string; // public path without extension, e.g. /work/volumes/cover
  alt: string;
  w: number;
  h: number;
  fit?: MediaFit; // cover = fill and crop; device = screenshot on its own blurred colour; icon = small mark on its own colour
  pos?: string; // object-position for cover crops
  caption?: string;
};

export type Figure = { layout: "wide" | "pair"; items: Media[] };

export type Section = {
  id: string;
  heading: string;
  body: string[];
  figure?: Figure;
};

export type Fact = { label: string; value: string; href?: string };

export type Project = {
  slug: string;
  name: string;
  kind: "App" | "Lab";
  headline: string; // short title for tiles
  summary: string; // one line for cards
  lede: string; // subtitle on the project page
  status: string;
  stat: string; // short figure beside the action, e.g. "979 commits"
  tags: string[];
  updated: string; // ISO date of the latest work
  action?: { label: string; href: string; external?: boolean };
  cover: Media; // 16:9 or wider, used for the page hero and the featured tile
  card?: Media; // square card image when the cover crops badly
  sections: Section[];
  facts: Fact[];
};

export type Update = {
  date: string;
  title: string;
  tag: string;
  href: string;
  media: Media;
};

const m = (slug: string, name: string, alt: string, w: number, h: number, extra: Partial<Media> = {}): Media => ({
  src: `/work/${slug}/${name}`,
  alt,
  w,
  h,
  ...extra,
});

const phone = (name: string, alt: string, caption?: string) =>
  m("volumes", name, alt, 660, 1434, { fit: "device", caption });

// Square device compositions (public/work/art) used in two-up figures.
const shot = (name: string, alt: string, caption?: string): Media => ({ src: `/work/art/${name}`, alt, w: 1600, h: 1600, caption });

export const projects: Project[] = [
  {
    slug: "volumes",
    headline: "Volumes: music, audiobooks and books",
    name: "Volumes",
    kind: "App",
    summary: "Music, audiobooks and books in one app, with your place kept on every device.",
    lede: "A player for the music, audiobooks and books on an Athion server, built for iPhone, iPad, Mac and Windows.",
    status: "TestFlight",
    stat: "979 commits",
    tags: ["iPhone", "iPad", "Mac", "Windows", "2026"],
    updated: "2026-10-27",
    action: { label: "Join with an access code", href: "/signup" },
    cover: m("volumes", "hero", "Volumes on a Mac, an iPad and an iPhone", 2400, 1350, { pos: "74% 50%" }),
    card: m("volumes", "iphone-nowplaying", "Volumes on iPhone, playing an album", 660, 1434, { fit: "device" }),
    sections: [
      {
        id: "overview",
        heading: "Overview",
        body: [
          "Volumes started in September 2026 as a music client for a lossless library on the rack. It grew into one app for three things people actually do with a home library: listen to music, listen to books, and read them.",
          "Every account is its own. Listening history, saved songs, progress and recommendations belong to the person who made them, and nothing one member does shows up for another.",
        ],
        figure: {
          layout: "pair",
          items: [
            shot("dev-iphone-home", "The Volumes home screen on iPhone", "Home: jump back in, top artists, new releases."),
            shot("inside-music", "The Volumes player on iPhone", "The player, with the quality of the file on screen."),
          ],
        },
      },
      {
        id: "music",
        heading: "Music that shows its work",
        body: [
          "Albums play from the original files, not a re-encoded stream. Tap the quality badge and Volumes shows what you are hearing: the server measures the file, the phone checks that the samples arriving are the same ones on disk, and anything that only claims to be high resolution is flagged.",
          "Connect Spotify and your own playlists, saved albums and top artists sit next to the library, so the app knows what you like before you have played anything in it.",
        ],
        figure: {
          layout: "wide",
          items: [m("volumes", "desk-music-home", "Volumes music home on the desktop", 1440, 900, { caption: "Music on the desktop app." })],
        },
      },
      {
        id: "audiobooks",
        heading: "Audiobooks and radio",
        body: [
          "Audiobooks come from Audiobookshelf, and your place in every book follows you between phone, iPad and desktop.",
          "Long-running shows live in the same place. The Art Bell archive, 1,615 nights of late-night radio, sits in Books as ordinary shows you can browse by year.",
        ],
        figure: {
          layout: "pair",
          items: [
            shot("dev-iphone-books", "The Books tab on iPhone", "Books: continue, your shelf, recommendations."),
            shot("inside-audiobooks", "The audiobook player on iPhone", "The book player."),
          ],
        },
      },
      {
        id: "read-along",
        heading: "Books that read along",
        body: [
          "On iPad, Volumes opens the book itself: a reader modelled on Apple Books, with real page curls, the book's own typography, and a two-page spread in landscape.",
          "Read-along plays the professional narration while the page highlights the sentence being spoken and turns itself. There is no text-to-speech anywhere: it is a real narrator or nothing.",
        ],
        figure: {
          layout: "wide",
          items: [m("volumes", "desk-readalong", "A book open with read-along highlighting", 1440, 900, { caption: "Read-along keeps the page and the narrator together." })],
        },
      },
      {
        id: "everywhere",
        heading: "On every screen",
        body: [
          "The same library runs on iPhone, iPad, Mac and Windows. Start a book on the phone, pick it up on the desktop, and the device you touched last is the one in charge.",
        ],
        figure: {
          layout: "pair",
          items: [
            shot("dev-ipad-home", "Volumes on iPad", "iPad, with the sidebar."),
            shot("inside-books", "The iPad book reader", "The reader."),
          ],
        },
      },
    ],
    facts: [
      { label: "Platforms", value: "iPhone, iPad, Mac, Windows" },
      { label: "Built with", value: "SwiftUI, AVFoundation, Rust, Tauri" },
      { label: "Library", value: "Jellyfin for music, Audiobookshelf for books" },
      { label: "Started", value: "September 2, 2026" },
      { label: "Commits", value: "979" },
      { label: "Availability", value: "Invited accounts, through TestFlight" },
    ],
  },
  {
    slug: "prime",
    headline: "Prime brings the home library to Apple TV",
    name: "Prime",
    kind: "App",
    summary: "Movies and shows from the home library, on Apple TV and the web.",
    lede: "A native Apple TV app for the film and TV library on the rack, with a web version for everywhere else.",
    status: "Private",
    stat: "Invite only",
    tags: ["Apple TV", "Web", "2026"],
    updated: "2026-09-03",
    action: { label: "Open prime.athion.me", href: "https://prime.athion.me", external: true },
    cover: m("prime", "cover", "The Prime home screen on Apple TV", 1280, 720),
    card: m("prime", "cover", "The Prime home screen on Apple TV", 1280, 720, { fit: "device" }),
    sections: [
      {
        id: "overview",
        heading: "Overview",
        body: [
          "Prime is a tvOS app written from scratch in UIKit for a Jellyfin library. It opens on what you were watching, plays films in their original quality, and stays out of the way.",
          "Accounts are invite only. The same Athion account signs in on the TV, on the web and in Volumes.",
        ],
      },
      {
        id: "sign-in",
        heading: "Sign in with a code",
        body: [
          "Nobody types a password with a remote. The TV shows a short code; you open athion.me/activate on your phone, sign in, and enter it. The TV signs itself in and renews quietly from then on.",
        ],
      },
      {
        id: "playback",
        heading: "Playback",
        body: [
          "At home, the TV plays remuxes straight from the server with no transcoding. Away from home it asks for a stream the connection can carry.",
          "HDR and Dolby Vision play as mastered. Prime checks what the TV can decode and picks the stream that keeps the original picture instead of a washed-out fallback.",
        ],
      },
      {
        id: "web",
        heading: "On the web",
        body: [
          "prime.athion.me is the same library in a browser, built with React and the Jellyfin SDK, with the same sign-in.",
        ],
      },
    ],
    facts: [
      { label: "Platforms", value: "Apple TV, web" },
      { label: "Built with", value: "UIKit, AVPlayer, React, Jellyfin SDK" },
      { label: "Started", value: "March 31, 2026" },
      { label: "Commits", value: "363" },
      { label: "Availability", value: "Invited accounts" },
      { label: "Web", value: "prime.athion.me", href: "https://prime.athion.me" },
    ],
  },
  {
    slug: "flux",
    headline: "Flux: group chat with encrypted calls",
    name: "Flux",
    kind: "App",
    summary: "Group chat with encrypted calls, screen sharing and music you listen to together.",
    lede: "A desktop chat app for a small group: servers and channels, encrypted voice and video, and private messages only the two of you can read.",
    status: "Archived",
    stat: "297 commits",
    tags: ["Mac", "Windows", "iPhone", "2026"],
    updated: "2026-03-18",
    cover: m("flux", "chat", "A Flux server with the general channel open", 1600, 1000),
    card: m("flux", "voice-square", "A Flux voice room with four people connected", 1400, 1400),
    sections: [
      {
        id: "overview",
        heading: "Overview",
        body: [
          "Flux was a Discord-style chat app built over five weeks in early 2026: servers, text and voice channels, direct messages and screen sharing, in a native desktop shell with a companion iPhone app.",
          "It is archived now. The code and the history stay.",
        ],
        figure: {
          layout: "wide",
          items: [m("flux", "settings", "Flux appearance settings", 1600, 1000, { caption: "Themes, sidebar position and an animated app border, per person." })],
        },
      },
      {
        id: "encryption",
        heading: "Encryption",
        body: [
          "Each person's key pair is made on their own device and the private half never leaves it. Direct messages are end-to-end encrypted with keys derived between the two people, and calls are encrypted with a key only the server's members hold.",
          "Text channels are protected in transit and stored so they can be searched.",
        ],
        figure: {
          layout: "wide",
          items: [m("flux", "search", "Searching a Flux server for a word", 1600, 1000, { caption: "Server-wide search across every text channel." })],
        },
      },
      {
        id: "voice",
        heading: "Voice, video and screen sharing",
        body: [
          "Calls run on LiveKit with noise suppression, per-person volume, and screen sharing from 480p up to 1080p at 60 frames a second, or lossless.",
          "Anyone in a voice channel can start a Spotify session. The queue is shared and playback stays in sync for everyone in the room.",
        ],
        figure: {
          layout: "wide",
          items: [m("flux", "voice", "A Flux voice room", 1600, 1000, { caption: "A voice room, connected over LiveKit." })],
        },
      },
    ],
    facts: [
      { label: "Platforms", value: "Mac, Windows, iPhone" },
      { label: "Built with", value: "Tauri, React, Rust, SQLite, LiveKit" },
      { label: "Built", value: "February 10 to March 18, 2026" },
      { label: "Commits", value: "297" },
      { label: "Status", value: "Archived" },
    ],
  },
  {
    slug: "homelab",
    headline: "The rack that runs all of it",
    name: "Homelab",
    kind: "Lab",
    summary: "The rack in the house that runs athion.me, Volumes and Prime.",
    lede: "One 42U cabinet: the server, network and power behind every service on this site.",
    status: "Running",
    stat: "All services",
    tags: ["Proxmox", "UniFi", "2026"],
    updated: "2026-11-07",
    action: { label: "Service status", href: "https://status.athion.me", external: true },
    cover: m("homelab", "cover", "A 3D model of the Athion rack, front view", 1600, 1000, { pos: "32% 50%" }),
    sections: [
      {
        id: "overview",
        heading: "Overview",
        body: [
          "athion.me left Vercel for the rack on April 26, 2026. Since September 23 nothing sits in front of it: requests come straight to the house and are answered by a web server on the rack with its own certificates.",
          "Everything else runs there too: the accounts behind this site, the Prime and Volumes libraries, the servers that sync your progress, and the status page.",
        ],
      },
      {
        id: "rack",
        heading: "The rack",
        body: [
          "A Kendall Howard 42U cabinet with glass doors. From the top: a metered power strip, a 24-port keystone patch panel, a UniFi Pro Max 24 PoE switch, a Dream Machine Pro, the cable modem, and three rack-mount PCs, one of them the Proxmox server. A U7 Pro access point hangs from the ceiling above it.",
          "The whole cabinet was planned in 3D first, with every cable, the speed it carries and the port it lands on.",
        ],
        figure: {
          layout: "wide",
          items: [m("homelab", "open", "The rack model with the side panels hidden", 1600, 1000, { caption: "The plan, with the side panels off to show the cable runs." })],
        },
      },
      {
        id: "services",
        heading: "What runs on it",
        body: [
          "Proxmox splits the server into small containers, one per job: the website, its database, Jellyfin, Audiobookshelf, the Volumes server, a build machine and a Git server.",
          "Whether the public services are up is shown live on status.athion.me.",
        ],
        figure: {
          layout: "wide",
          items: [m("homelab", "status", "The Athion status page", 1600, 1066, { caption: "status.athion.me" })],
        },
      },
    ],
    facts: [
      { label: "Cabinet", value: "Kendall Howard LINIER 42U" },
      { label: "Network", value: "UniFi Dream Machine Pro, Pro Max 24 PoE, U7 Pro" },
      { label: "Server", value: "Proxmox VE" },
      { label: "On the rack since", value: "April 26, 2026" },
      { label: "Rack plan", value: "athion.me/rack (members)", href: "/rack" },
      { label: "Status", value: "status.athion.me", href: "https://status.athion.me" },
    ],
  },
];

export const updates: Update[] = [
  {
    date: "2026-10-25",
    title: "Volumes now proves the quality of what you hear",
    tag: "Volumes",
    href: "/volumes#music",
    media: phone("iphone-nowplaying", "The Volumes player"),
  },
  {
    date: "2026-10-19",
    title: "1,615 nights of Art Bell, in Volumes",
    tag: "Volumes",
    href: "/volumes#audiobooks",
    media: m("volumes", "desk-show-archive", "A radio show archive in Volumes", 1440, 900, { pos: "20% 50%" }),
  },
  {
    date: "2026-10-19",
    title: "Every account keeps its own listening",
    tag: "Volumes",
    href: "/volumes#overview",
    media: m("volumes", "ipad-home", "Volumes on iPad", 1032, 1376, { fit: "device" }),
  },
  {
    date: "2026-10-12",
    title: "Read-along: the narrator turns the page",
    tag: "Volumes",
    href: "/volumes#read-along",
    media: m("volumes", "ipad-reader", "The Volumes book reader", 1032, 1376, { fit: "device" }),
  },
  {
    date: "2026-09-23",
    title: "athion.me now answers straight from the rack",
    tag: "Homelab",
    href: "/homelab#overview",
    media: m("homelab", "open", "The Athion rack with its side panels off", 1600, 1000, { pos: "45% 40%" }),
  },
  {
    date: "2026-09-21",
    title: "Volumes comes to Mac and Windows",
    tag: "Volumes",
    href: "/volumes#everywhere",
    media: m("volumes", "desk-music-home", "Volumes on the desktop", 1440, 900, { pos: "30% 50%" }),
  },
];

export function getProject(slug: string): Project | undefined {
  return projects.find((p) => p.slug === slug);
}

export function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatLongDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
