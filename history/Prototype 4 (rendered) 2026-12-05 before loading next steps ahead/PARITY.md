# Prototype 4 (rendered) vs Prototype 4 (live) — parity

Goal (owner, 2026-12-04): "i want the site to be a one to one of the live version the diferance is that this has pre
rendered videos instead of rendering live i shouldnt be able to tell the differance".
Compared side by side in one Brave window (1530 x 790 page, this laptop), both served (live
http://localhost:4190/homes/wareef-a28/, rendered http://localhost:4193/ via `Start site.bat`). Screenshots:
`parity shots\` (live-* and rendered-* pairs).

## Live site inventory, by state, and what the rendered site does

| State / part | Live site | Rendered site |
|---|---|---|
| Page | homes/wareef-a28/index.html, its `<style>` | same markup, ids and texts; `live.css` = that `<style>` verbatim |
| Language | `#lang-toggle`, Arabic first, RTL, arabic.js | same arabic.js and toggle |
| Opening | drop from the sky, hold, lift into the orbit; "Skip to the house" | the live opening filmed whole (flights\opening.mp4, 13 s), same Skip button; hands over to the orbit film on its last frame at full speed (skipped: from the lift's end, still, picking up) |
| Top bar | Orbit, Questions, Book a visit, shown on hover | same |
| Whole house view | `#to-orbit`, hidden at the orbit | same; from a stop: plan (fade), short hold, flight out at the live 0.6 pace |
| Orbit | 55 s round, waits 4 s after a drag, picks up over 2 s, centring slide | the film of the live orbit, played by the browser at 60 fps (0 dropped frames measured); picks up by playing slower-to-full speed, not by seeking |
| Drag | OrbitControls with damping | a scrub (owner's choice, 2026-12-05): a drag anywhere moves the scrub bar's handle by the drag's distance and the film (orbit.mp4, loaded whole at the start) follows it eased like OrbitControls damping (0.05 a 60th), coasting after release (owner: "add the easing"); drag anywhere one stage height a turn as live, eased 0.03 a 60th while dragging (0.05 in the coast), at most 5 deg a shown frame, 1.5 s wait before the slow turn (live: 4 s). Seeks 8 ms typical, 40 ms worst |
| Floor pointed at | gold glow, brighter glass, gold band; fades | drawn live from the live model (live3d.js) with a camera lined up with the film frame (worst 2.9 px), brightness matched to the filmed glow; 57 fps pointing |
| Picking a floor | raycast against hit boxes | the same raycast at the same hit boxes, live |
| Tip + leader | box up-right of a dot on the floor's front corner | same box, same formula, anchor projected live |
| Plan room mist | roomSwirl mist per room | the same mist, drawn live with the plan's camera (lined up with the plan picture) |
| Stop doorway lights | doorway corners projected by the stop's camera | the same corners projected live (matches the old shapes within 1 px) |
| Cursor | ring, grows over a floor, room or button | same |
| Start walkthrough | at the orbit; starts at the street (outside) | same, starts outside |
| Orbit → plan | camera flight | a quick turn (0.45–0.7 s, eased, the film scrubbed) to the street-side angle, then the live flight filmed from there; no gap, no black frame (re-filmed, 0 black frames) |
| Plan → orbit | flight back | the flight back, its flight and the orbit frame it lands on made ready while the plan is open, so it starts at once |
| Plan | sized by the screen's height, sides cropped on narrower screens | the flight's last frame, sized and placed the same way (checked at 1530 x 790 and 1146 x 790: rooms land within a few pixels), the live dots only (no guard's rooms / parking court, as live) |
| Room card | one click; double click goes in | same; double click goes into the room's stop (every room with a live stop), pictures only where live has no stop |
| Walk through this floor | the picked stop, else upper hall (first floor) / living room | same |
| Plan ↔ stop | camera descent / ascent | plain fade (owner: "dont do flights in and out of rooms to floor plan keep those a fade in/out") |
| Switch floor (unit) | camera move | plain fade |
| Stops | 19 money-shot stops, 57 ways on | the same 19 stops (360° pictures) and 57 ways, 67 filmed moves |
| Stop: ways on | `.tour-door` + `.tour-way` fog/edge | same classes and DOM, same pointer picking |
| Leave the tour | chip in the street's bottom row, back to the orbit | same chip, back to the orbit with the live veil (a fade) |
| Stop pictures | strip bottom right; arrows step through them, Esc closes | same, arrows as live (no longer turn the view) |
| Detail dots | none near buttons or over doorways | same rule |
| Minimap | the live plan from above, bottom left | the live minimap's own plan pictures (minimap\), same marks |
| Wheel / keys | up steps in, down steps out, Esc out | same |
| Questions, Book a visit | panel, dialog | same; visits saved to data\visit-requests.json (private, never served) |

## Still different, and why

- Stops on a screen wider than 16:9 are framed about 8% tighter than live: the moves are 16:9 films, and the stop's
  picture is cropped like them so a move starts and ends without a jump.
- Entering a plan always comes from the street-side angle (one flight per floor, owner's choice to keep it small); the
  live site flies down from wherever the orbit is. The quick turn to that angle is the one added movement.
- From an outdoor stop, Whole house view goes plan (fade) then flight out; the live site flies straight out from there.
- Films have a fixed resolution (1600 x 900): on a much larger screen they are softer than the live 3D.
- The orbit has a scrub bar, and a drag anywhere on the orbit scrubs it (owner, 2026-12-05); the live site has neither.
- Time of day, Add your model, free walk: 3D-only parts of the live page, left out.

- Floor to floor: the live glide, filmed (flights\switch-*.mp4). Orbit film 854 x 480 at 120 fps (owner, 2026-12-05).
