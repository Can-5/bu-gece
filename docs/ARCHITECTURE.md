# Architecture

One page, no server and no framework. The canvas does most of the work, and the rest of the page changes only when the night changes, so a framework would add weight without saving code. A native app was rejected: this has to open on a phone too.

**Positions.** Astronomy Engine gives each body as a J2000 vector from the place itself. One matrix per moment turns these and the star catalogue into east, north and up, so stars and planets cannot drift apart. Refraction is added last. The largest difference from 36 JPL Horizons positions is 0.25 arc minutes.

**When a planet can be seen.** `limits()` in `sky.ts` maps brightness to the least altitude and the least depth of the Sun. These are rules of thumb. "Best" is the highest point while the sky is properly dark, or in twilight if there is no such moment.

**Meteor counts.** ZHR, radiant altitude, population index, distance from the peak and the faintest visible star, which town light or the Moon limits. The Moon's part is an estimate.

**Time.** Everything is kept as an instant and shown in the zone of the chosen place. A night runs from 40 minutes before sunset to 40 minutes after sunrise, or for 24 hours where the Sun does neither.

**The yearly list** is worked out in slices of 12 ms, so the sky stays smooth.
