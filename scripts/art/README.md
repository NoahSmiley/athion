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

`og.html` renders the link preview, 1200x630, saved as PNG to
`src/app/opengraph-image.png` (Next serves it as og:image on every page).

## The mark (`mark/`)

`mark/mark.js` builds the Athion mark (a steep rise over a round top, a long
fall, then a level line) on Neuralink's 56 x 35 grid with a 2.2 stroke;
`mark({ x0: 1.2, ax: 6.8, tx: 34, R: 5.6 })` is the chosen version, and `sw`
changes the stroke for the icons (4.4 for `src/app/icon.svg`, 3.4 for the
home-screen icon). The left leg's flat end is a filled wedge, never a clip: Safari
clips a stroked path to its geometry and flattens the round top. Paste the output
paths into `src/components/brand/mark.tsx`. `mark/apple-icon.html` renders
`src/app/apple-icon.png` at 180x180 with `render.mjs`.
