// Every patent figure on the site, by name. The landing keeps its own sequence in
// plotter.ts; pages and tiles ask for figures here.
import type { Fig } from "@/components/door/figs/geom";
import { figAP, figDetail, figStack } from "@/components/door/figs/hardware";
import { figBook, figPhone, figTV, figVoice } from "@/components/door/figs/products";
import { figFluxApp } from "@/components/door/figs/flux";
import { figCabinet, figPath } from "@/components/door/figs/homelab";
import { figDevices } from "@/components/door/figs/volumes";
import { figCeiling, figDirect, figHouse, figNetwork } from "@/components/door/figs/homelab-more";
import { figBadge, figDac, figPageTurn, figVolumesCover } from "@/components/door/figs/volumes-more";
import { figAccounts, figArchive, figDesktops, figShelf, figSpotify } from "@/components/door/figs/volumes-news";
import { figLivingRoom, figPrimeCard, figWebPlayer } from "@/components/door/figs/prime-more";
import { figHeadset } from "@/components/door/figs/flux-more";
import { figUiActivate, figUiPlayback, figUiWeb } from "@/components/door/figs/prime-ui";
import { figUiKeys, figUiVoiceRoom } from "@/components/door/figs/flux-ui";
import { figFluxPerf } from "@/components/door/figs/flux-perf";
import { figUiAudiobooks, figUiReadAlong, figUiReader, figUiSignal } from "@/components/door/figs/volumes-ui";
import { figUiContainers } from "@/components/door/figs/homelab-ui";

// Each name belongs to one place on the site; nothing is shown twice. The landing's
// own seven (phone, book, tv, voice, stack, switch, ap) stay on the landing.
export const FIGURES = {
  // The landing's figures
  phone: figPhone,
  book: figBook,
  tv: figTV,
  voice: figVoice,
  stack: figStack,
  switch: figDetail,
  ap: figAP,
  // Volumes page
  devices: figDevices,
  signal: figUiSignal,
  radio: figUiAudiobooks,
  readalong: figUiReadAlong,
  reader: figUiReader,
  // Home page: covers, stories, the Volumes rail
  volumesCover: figVolumesCover,
  primeCard: figPrimeCard,
  headset: figHeadset,
  house: figHouse,
  badge: figBadge,
  archive: figArchive,
  accounts: figAccounts,
  pageTurn: figPageTurn,
  direct: figDirect,
  desktops: figDesktops,
  dac: figDac,
  spotify: figSpotify,
  shelf: figShelf,
  // Prime page
  livingRoom: figLivingRoom,
  webPlayer: figWebPlayer,
  activate: figUiActivate,
  stream: figUiPlayback,
  web: figUiWeb,
  // Flux page
  fluxapp: figFluxApp,
  keys: figUiKeys,
  voiceRoom: figUiVoiceRoom,
  fluxPerf: figFluxPerf,
  // Homelab page
  cabinet: figCabinet,
  containers: figUiContainers,
  path: figPath,
  network: figNetwork,
  ceiling: figCeiling,
} satisfies Record<string, () => Fig>;

export type FigId = keyof typeof FIGURES;
