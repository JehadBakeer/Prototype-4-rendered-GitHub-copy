# Orbit renderer: how the exterior orbit is drawn, and how to replace it

Phase 01 (performance, 2026-12-19) put the video orbit behind one small object so a
future renderer (Gaussian splat, phase 02) can replace it without touching the rest
of the site. This file is the contract.

## The pieces and who owns what

| Responsibility | Where | Renderer-specific? |
|---|---|---|
| Turn progress, easing, drag, coast, auto-turn, guided 360 | `app.js` `loop()` (turn, speed, orbitTour) | No: speaks only progress 0..1 to the renderer |
| Pointer and touch input on the house | `app.js` `view` pointer handlers, `ui.js` | No |
| Drawing the house at an angle | `app.js` `orbitRenderer` (video today) | **Yes: the only part to replace** |
| Which floor is under the pointer, floor glow, tip position | `live3d.js` `pickOrbit(u, v, t)`, `drawOrbit(t, glows, place)`, `tipOf(level, t)` | No: driven by film time `t = progress * 54` from proxy hit boxes |
| Flights into floors, floor switches, opening, plans, rooms | `app.js` flights, `walkthrough.js` | No (they start/end on the rest angle) |

## The interface (`window.SiteOrbitRenderer`)

```js
orbitRenderer = {
  kind: 'video',
  initialize(): Promise<boolean>,  // resolves when any angle can be shown
  activate(),                      // place it on the stage, ready to show
  setProgress(p),                  // show angle p (0..1, wraps); may coalesce
  progress,                        // angle actually on screen now (0..1)
  play(turnsPerSecond),            // slow turn; 0 = still
  resize(),                        // stage changed size
  suspend(),                       // off screen: stop all decoding/drawing
  resume(),                        // back on screen
  dispose(),                       // free decoders, GPU memory, blob URLs
}
```

`setMode()` in `app.js` calls `suspend()` when a plan or a stop takes the screen and
`resume()` at the house. The loop calls `setProgress()` while the hand turns the house
and `play()` for the slow turn.

Video-only parts that a splat renderer will not need: `holdAt()` (exact frames under
flights), the drag copy (`orbit-drag.mp4`) and its hand-off, `sharpenLater()`,
`fetchWhole()` of the films. A splat renderer simply draws the camera for `progress`.

## Camera calibration (exact; from `live3d.js` `orbitCamera(t)`)

* Film: 1600 x 900 (16:9), 60 fps, 3240 frames = 54 s = one full turn, 9 frames per degree.
* Progress `p` = film time / 54 s = frame / 3240.
* Centre (look-at) `CENTRE = (0.98, 5.2, -0.05)` (metres, three.js world, y up).
* Camera on a circle: `a = start - 2*PI*p`, `start = atan2(HERO.x - CENTRE.x, HERO.z - CENTRE.z)`, `HERO = (5.5, 1.8, 32)`.
  Position `= CENTRE + (sin(a) * 44, 10.5, cos(a) * 44)` (so height y = 15.7).
* Vertical field of view 30 degrees, up = +y, `lookAt(CENTRE)`.
* Centring slide: `camera.setViewOffset(1600, 900, dx, dy, 1600, 900)`, with `dx, dy` from the
  72-entry table `centreTable()` (the house's picture centre at each 5 degrees, interpolated).
  The splat camera must apply the same offset or the floor glows will not line up.
* Rest view (end of the opening) = film time 5.4041 s (`flights.json` `opening.endTime`), p = 0.1001.
* Every floor's flight starts and ends on the rest view.

`Live3D.debug.orbitCamera(t)` returns this camera for film time `t`; a splat renderer
should take its camera from there so the glows, tips and hit tests (all computed with
the same camera) stay aligned.

## Replacing the video with a splat (phase 02 outline)

1. Build `splatRenderer` with the interface above, drawing into its own canvas placed
   where `#orbit-frame` is (`orbitPlace()` gives the box; the film covers the stage the
   same way).
2. `setProgress(p)`: set the camera from `Live3D.debug.orbitCamera(p * 54)` and request
   one frame (render on demand). `play(r)`: advance p by `r * dt` each frame.
   Report `progress` = the p of the frame last drawn.
3. `suspend()`: stop its render loop and drop GPU work; `dispose()`: free buffers.
4. In `app.js` set `orbitRenderer = splatRenderer` and stop downloading the orbit films
   (`films`, `sharpenLater`). Keep `holdAt()` for the rest frame only while the flights
   are still films, or render the rest view from the splat at p = 0.1001.
5. Floor picking/glow (`live3d.js`) needs no change.
