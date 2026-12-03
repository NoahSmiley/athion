# Card art

HTML templates for the images in `public/work/art`, rendered in headless Chrome.
They read source screenshots from `~/projects/AthionMusic/.claude/ad-film/v2/img`,
`~/projects/Prime/docs`, and a light render of `~/projects/rack-plan/rack.html`.

Render one (Chrome must be running with `--remote-debugging-port=9301`):

    node cdp.mjs 9301 ./render.mjs file://$PWD/volumes-feature.html out.png 2400 1350

Then `cwebp -q 85 out.png -o ../../public/work/art/volumes-feature.webp` plus an
800px-wide `-800.webp` copy.

Sizes: `volumes-feature` 2400x1350, `volumes-feature-tall` 1600x2000, cards and
`inside-*` / `dev-*` 1600x1600, `news-*` 800x800.

`og.html` renders the link preview (the mark alone on black), 1200x630, saved as PNG to
`src/app/opengraph-image.png` (Next serves it as og:image on every page).

## The mark (`mark/`)

`mark/mark.js` builds the Athion mark (a steep rise over a round top, a long
fall, then a level line) on Neuralink's 56 x 35 grid; the stroke grows inward so the outer edge stays put.
`mark({ x0: 1.2, ax: 6.8, tx: 34, R: 5.6, sw: 3 })` is the site's mark (3 matches
the weight Neuralink's mark reads at in a header), 5.6 for `src/app/icon.svg`, 4.4
for the home-screen icon. The left leg's flat end is a filled wedge, never a clip: Safari
clips a stroked path to its geometry and flattens the round top. Paste the output
paths into `src/components/brand/mark.tsx`. `mark/apple-icon.html` renders
`src/app/apple-icon.png` at 180x180 with `render.mjs`.

## The drawings (landing and site)

`src/components/door/plotter.ts` is the pen; the figures are in
`src/components/door/figs/` (`products.ts`: the phone, the book, Prime's box and
remote, Flux's voice engine; `hardware.ts`: the rack). Each figure returns
polylines with a kind (outline, detail, fine, dimension, centre line) and
reference numerals numbered by figure (FIG. 1 uses 10s, FIG. 2 20s...). To look
at one figure still, bundle a page that calls
`startPlotter(canvas, pen, { still: true, only: i, fill: true })` with esbuild.

The member site uses the same pen. `src/components/plot/registry.ts` names every
figure, and each name belongs to one place: the home page tiles, each news story,
each product page's hero, features and cards. Nothing is shown twice, so a new
placement gets a new figure. `<Plot ids={[...]} />` draws a figure when it scrolls
into view (`bare` for small tiles, `loop` to cycle like the landing), and
`<Field kind=... />` runs one of the moving line studies (harmonograph, guilloche,
contours, ink) behind a product hero and its closing band. Product pages are laid
out like openai.com/codex from `src/lib/pages.ts`.
