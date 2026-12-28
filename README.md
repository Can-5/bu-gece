# Bu Gece

What can be seen in the sky tonight, from your own town, in Turkish. One HTML file that works without a network.

![Bu Gece](docs/bu-gece.png)

- The sky as it looks when you stand outside: 5044 stars, the constellations with their Turkish names, the planets, the Moon and the Milky Way. Drag to turn, zoom, or play the whole night.
- A chart of the night: when each planet can be seen, when best, where, and how many fists above the horizon.
- The coming year: meteor showers with the number to expect under your sky, eclipses, and close meetings of the Moon and planets.
- 6270 places: every one in Turkey listed by GeoNames with over 15 000 people, elsewhere those over 100 000 and the capitals.
- Red light, which spares eyes that are used to the dark.

It does not know about clouds. Meteor counts and the effect of town light are estimates.

## Use

```
pnpm install --ignore-workspace
pnpm build        # dist/index.html, open it with any browser
pnpm test         # against JPL Horizons and US Naval Observatory values
pnpm test:ui      # in a real browser, after a build
```

Licence: MIT. Data and fonts: see [THIRD_PARTY.md](THIRD_PARTY.md).
