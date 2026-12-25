# Lettering and art

`public/routebook` holds pieces of Deadlock, © Valve, from the game's own files (by way of
https://assets-bucket.deadlock-api.com), used on this free fan page:

- Fonts: Valve Oracle (headings, labels) and Valve Pulp (signs, menu words), cut down to Latin
  letters. The licence inside each file: "Like other Valve game content, you may use this font to
  create Fan Art, as described in the Steam Subscriber Agreement." Body text is Jost, as on
  playdeadlock.com (SIL Open Font License). The game also uses Retail (a paid font from another
  foundry): don't add it here.
- `h/` and `c/`: every hero's cut-out head (map, lists) and card (roster).
- Paper, torn strips, tabs, speech tags, slab, specks and skyline: cut from the shop, the menus and
  the settings screens, recolored and made small. `i/`: icons, pings and lane signs.
- `arrow-1.png`, `arrow-2.png`: the game's pointer, redrawn.

The map isn't a picture. `shapes.js` holds the streets, rooms, tunnels, names and markers as
outlines, traced from the minimap by `scripts/routebook-trace.py`, and `map.js` draws them at the
screen's own resolution at every zoom.

Colors, tilts and shadows in `skin.css` and `map.js` are from the game's stylesheets and
playdeadlock.com. What the screens follow: header = the street signs on "City Never Sleeps"; side
panel = the Curiosity Shop's catalogue; plans = the Esc menu; dialogs = the Keybind Map slab; hold
for the ping wheel. Enemies are red and allies wear their lane's color, as on the minimap.

The tool icons the game has no need for (pen, eraser, arrow, zone, ...) are drawn in `ui.js`.
Browsers keep these files for a month: give a changed file a new name.
