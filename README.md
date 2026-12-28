# Candlesnart

A single-page scroll-narrative website for a hand-painted candles & art brand.

**The concept:** a candle has to fall apart to become art. The first half of the
page is a near-monochrome world (bone, wax, shadow, one amber flame). As you
scroll, the candle lights, melts, tips, and falls off the table — and at the
moment of impact the wax detonates into a paint splatter and the whole site
inverts into full technicolor. Everything after lives in that color world:
the shop, draggable wax blobs, a paintbrush cursor, and a relightable candle.

## Running it

It's one self-contained file. Open `index.html` in a browser, or serve it:

```
python3 -m http.server 8000
```

Libraries (GSAP, ScrollTrigger, Lenis, Matter.js) and fonts load from CDN.
If the CDN is unreachable, the site degrades to the static storyboard mode.

## Structure

- **Acts I–VI** — one pinned, scrub-driven GSAP timeline (`tl`, 0–100 units)
  over a sticky stage. All SVG vector art, no photos, no 3D.
- **Act VI impact** — `detonate()` / `undetonate()`, driven with hysteresis
  from the master ScrollTrigger's `onUpdate` so it replays cleanly in reverse.
- **Act VII** — normal scrolling sections; the splatter-to-grid transition,
  Matter.js blob playpen, shop, about, contact, finale.
- **Reduced motion / no-JS / CDN failure** — `#storyboard`: the seven acts as
  captioned still frames, zero animation, followed by the working shop.

## Iteration knobs

| What | Where |
|---|---|
| Act timings | timeline positions in section 4 of the script (0–100 scale) |
| Scroll length of the story | `#stage-wrap` height (820vh desktop / 560vh mobile) |
| Tip resistance strength/zone | `REZ` object + the `onUpdate` block (section 5) |
| Particle counts | `MAXP`, debris `n` in `spawnSplatter` |
| Palette | CSS custom properties + `PALETTE` array |
| Impact trigger point | the `0.72` / `0.695` progress checks in `onUpdate` |

## TODO for launch

- Replace the vector product art with **real photos of the real candles**
  (see `.photo-note` in the shop section).
- Swap the placeholder tagline/copy for the brand's real voice if it differs.
- Point the contact form at a real endpoint (currently a `mailto:` placeholder).

## Godspeed (separate project, in `godspeed/`)

**To play, open `godspeed/godspeed.html`.** It is one offline file.

A 3D open-world speed and flight game in an endless world of cities, desert,
snow, jungle and a volcano. The source is
`godspeed/index.html` (page, HUD, menu) and `godspeed/game.js`; after editing,
run `godspeed/build.mjs` (see its header) to repack the single file.
Three.js 0.170.0 loads from jsDelivr. Serve the folder and open it:

```
python3 -m http.server 8000 --directory godspeed
```

Progression lives in `RANKS`, `TOP` (sprint speed in m/s per rank) and `need()`
at the top of `game.js`; abilities and their unlock ranks are in `ABIL`.
Regions and landmarks are `biome()` and `MARKS`. The far-ground shader repeats
`land()` and `biome()` in GLSL (`LD`, `BI`), so change both together. Time travel
ages are `ERAS` and `EMAP`, and the time break itself is `breakTime()` and
`updTime()`; swinging, gliding, zipping and landing are in `moveMode()`. Rivals are `RIVALS`, `strike()` and `updRival()` (one per age). The hero's
size per rank is `heroSize()` and the muscle build is `muscle()`.

## Duskline (separate project, in `duskline/`)

**To play, open `duskline/duskline.html`.** It is one offline file.

A third-person swinging game in a painted city: nine timed routes against a
rival, four kinds of repeatable job, tricks and combos, levels, eight outfits,
eighty lanterns, a glide, slow time and four skies. North of the city stands
Cloudbreaker, a 1,000 metre mountain above a sea of cloud, with a giant forest,
a canyon, three routes and a board to ride down on. Everything (city,
hero, textures, music) is generated in code, with no image or model files.

- `look.js`: brush texture, skies (`SKIES`), lighting and haze (`PAINT`), final image pass with reflections
- `city.js`: city plan, colliders, baked sunlight, building, street, tree and car shaders
- `hero.js`: the hero's sculpted body (`PARTS`), skeleton, poses (`POSE`), scarf, wings and outfits (`FITS`)
- `mountain.js`: Cloudbreaker: height field, forest, canyon, camps, clouds, warm wind and wind rivers
- `extras.js`: airship, steam vents, weather, job beacons, balloons and Magpie the rival
- `main.js`: movement, camera, routes (`ROUTES`), jobs (`JOBS`), tricks and levels, HUD, sound and input

Swings are guided arcs along your heading (`hook()` and the `swing` branch of
`step()`), not a free pendulum. After editing, run `duskline/build.mjs` (see its
header) to repack the single file.

## Emberwing (separate project, in `emberwing/`)

**To play, open `emberwing/emberwing.html`.** It is one offline file.

A third-person dragon game. You hatch with a 25 cm wingspan in a world gone
dark, eat lights to grow through five ages, hide from a shadow serpent while you
are small, and hunt it down once you span 185 m. The island never changes size;
only you do. Everything is generated in code, with no image, model or sound files.

- `look.js`: night to sunrise palettes (`DAY`), lighting, haze, sky, final image pass
- `world.js`: height field, nested ground rings, plant layers (`scatter()`), solid things (`solids()`)
- `creatures.js`: the dragon and its eight eggs (`EGGS`), the Hollow, glooms, sparks, ribbons
- `main.js`: ages and pacing (`AGES`), upgrades (`GIFTS`), flight, hunting, the last fight, HUD, sound, input

Plants are placed on the graphics card from a small random texture, and
`solids()` repeats the same sums in JavaScript, so change both together. After
editing, run `emberwing/build.mjs` (see its header) to repack the single file.

## Coldfall (separate project, in `coldfall/`)

**To play, open `coldfall/coldfall.html`.** It is one offline file.

A third-person speed game on one 12 km mountain. Skydive from a plane, fly a
wingsuit through the clouds, land on a snowboard without losing speed, and snipe
in slow motion while steering the bullet. Kickers, boost pads and grind rails line
the whole run, and landed tricks chain into combos that pay out as speed. Eleven
missions plus free ride.
Everything is generated in code, with no image, model or sound files.

- `look.js`: times of day (`TIMES`), lighting, volumetric clouds, sun shadows, final image pass and scope
- `mountain.js`: height field (`raise()`), run and canyon lines, snow and rock shading, trees and rocks
- `rider.js`: sculpted rider, poses (`POSE`), outfits (`FITS`), board, wingsuit, rifle
- `props.js`: railway and train, village, gondola, targets, machines, powder, tracks, snowfall
- `park.js`: rails (`RAILS`), boost pads (`PADS`), slalom flags, light trails and the sonic cone
- `main.js`: movement (`move()`, `grind()`), tricks (`trick()`, `bank()`), shooting, enemies, missions (`JOBS`), camera, HUD, sound, input

The terrain sums exist twice, in GLSL (`LAND`) and in JavaScript (`samp()`,
`solids()`), so change both together. After editing, run `coldfall/build.mjs`
(see its header) to repack the single file.

### Ascension, gods and building (Coldfall)

- **Build ahead of you** (keys 1 to 4, or the Ramp button on a phone): ramp, mega ramp, rail, loop.
- **Combos**: hold Q on snow to manual, change grabs mid air, transfer between rails. Every new trick in a combo adds to the multiplier, up to x60, and a live combo makes the board faster.
- **T for tricks** (Trick button on a phone): hold it and the game jumps, picks a trick that fits your air time from a book of 27, lands it, then manuals until the next one. Tap it on a rail for 8 more slides. Doing it by hand scores more.
- **Ascension**: four trials in one ride (25 different tricks in one combo, 2,500 m of grinding without a fall, 1,200 km/h on the board, a 10,000,000 point combo). A crash costs one trial. The other way in is god speed: hold a course's target for one second on the board (First Drop 1,220 km/h, Five Eyes 1,300, White Wall 1,200, High Wire 1,450, Wolfpack 1,350, Summit to Lake 1,350; `GODSPEED` in `main.js`). The menu can switch this off, or lock the gods again. Finishing unlocks two characters.
- **Silver Surfer**: click fires a beam, hold F grabs and throws planets, 1 smashes two planets, 2 bends the world, 3 opens a black hole.
- **Thor**: click throws the hammer, hold F for lightning, 1 storm, 2 ground slam, 3 rainbow bridge.
- Space switches a god between flying and the board. Typing `godmode` in the menu (or tapping the title seven times) unlocks both.
- Ramps sit off to the sides of the run, never pull you in, and are solid from the side and back. `fit()` in `mountain.js` is the one ramp surface that both the drawing and the physics use. The middle is always clear.
- Rock and snow relief is painted once at start by the graphics card (`BAKE` in `look.js`). `Post` adds ambient occlusion and contact shadows, except on Low.
- **Heroes**: Silver Surfer, Thor, Doctor Strange, Ghost Rider, Moon Knight, Magneto and Static. Click attacks, hold **F** for the second attack, number keys use the powers listed at the top left. The ring in the middle of the screen is where everything goes; it turns red on a target.
- **Flying as a hero**: **S** stops you and you stay stopped (low down, you land and stand). Hold **Shift** while stopped to power up, let go to launch. **W**, **E** or **Space** just flies off. On a phone, use the Stop button.
- **Hammer**: click throws it, it flies wherever you look, click again calls it back.
- `coldfall/heroes.js` is the roster: looks, attacks and powers. Add an entry there to add a hero.
- `coldfall/gods.js` holds the powers. The world bend is in `look.js` (`BEND`), applied to every material.
- Silver Surfer and Thor are Marvel characters. This is a personal fan project, so rename them before any public release.

## Blink

`blink/` is a chain of five games joined by one eye. Finish a dream, your lids close, and a huge eye opens with the next world showing through its pupil. Open `blink/blink.html`; it works offline.

1. **The Mountain**: the real Coldfall, unchanged, running in a frame. Each time through the chain it plays a different mission.
2. **Christmas Eve**: fly Santa's sleigh, dive into the light above a chimney, steer down the shaft, leave the present. Five houses, plus presents to throw.
3. **Neon Run**: ten kilometres of banked, looping track above a night city, against five rivals.
4. **Extinction**: ride a raptor down a canyon with a T. rex behind you.
5. **Small Hours**: you are a toy car in a giant bedroom. Five batteries wake the alarm clock, and the alarm clock wakes you.

After the last one you can go back to sleep, and every dream gets faster. Pause (Esc) can skip a dream.

Files: `main.js` runs the order and the transitions, `eye.js` draws the eye, `engine.js` is picture, sky, particles, sound and controls, `kit.js` is shapes and sculpting, and each dream has its own file (`cold`, `xmas`, `neon`, `dino`, `toy`). To add a dream, write a file with the same shape and add it to `DREAMS`. `guest.js` is the small script that reports when a Coldfall mission ends. Build with `node blink/build.mjs <folder with node_modules>`, after building Coldfall.

## The Big One (separate project, in `bigone/`)

Open `bigone/bigone.html` in a browser. It is one offline file. You ride a board across six seas with a giant wave chasing you, and at the end you turn round and surf it.

* **Pad**: steer. `[` and `]` change how much it turns.
* **Shift**: go heavy. Hold it down the faces of waves and let go on the way up. Hold it into the water from high up to dive under and burst back out.
* **Space**: jump. In the air, tap for tricks (steering makes it a corkscrew, Shift makes it a front flip) or hold for a grab.
* **Click**: raise your own wave in front of you. You hold three, and they refill.
* **S**: look back at the wave. **Esc**: pause.
* **F**: show the frame rate and what the picture is running on. It also shows while paused.

Landing smoothly on a down slope builds flow, and flow raises your speed. If the wave catches you, you restart that sea, and the wave eases off a little each time.

Files: `sea.js` is the ocean, `props.js` is the rider, whales, serpent and rocks, `main.js` is the game, `engine.js` is picture, sound and controls, `kit.js` is shapes. The height of the sea is worked out twice, in the shader and in `sea()`, so change both together. Build with `node bigone/build.mjs <folder with node_modules>` (three 0.170.0, esbuild, @fontsource/shrikhand, @fontsource/figtree).
