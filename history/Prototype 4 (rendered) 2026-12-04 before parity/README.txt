PROTOTYPE 4 (RENDERED)
======================
(Renamed 2026-12-01 from "Wareef Walkthrough (no render)". The live 3D site is "Prototype 4 (live)".)

The Wareef A28 tour with no 3D: one 360° picture per stop and a video for each move, made from the live 3D site
(Prototype 4 (live)). It runs on slow phones. First floor only for now (owner, 2026-12-01): the upper hall, the family
lounge, the primary suite and bedrooms 02, 03 and 04. The stair down and the stair to the roof show "coming soon".

OPEN IT
  Double-click index.html, or run  node "tools\capture-server.js"  and open http://localhost:4193
  (launch entry: prototype-4-rendered).

THE SITE (2026-12-01, owner: "move over all the functionality of the live site, like the photos, orbit mode and the floor plans")
  It works like the live site, from pictures:
  Orbit        a film, orbit.mp4 (owner, 2026-12-02: "just make it a video that goes around the house automatically ... when
               I drag, play the video forward or in reverse"): one full turn at 60 frames a second, 54 s round, looping, no
               controls. It keeps turning while pointed at ("don't stop the auto rotate until the mouse drags"); a drag, by
               mouse or finger, turns it forward or back. It feels like the live orbit (2026-12-03, owner: "copy the feeling
               of the live site"): the drag is damped like the live site's controls (it eases in behind the hand and
               coasts to a stop), the slow turn waits 4 s after a drag and picks up speed over 2 s, and the lit floor
               fades in and out as the live glow does, a soft gold over the floor with no outline. Every frame shown,
               playing or scrubbed, is handed to the graphics card, so the mask is always the frame on screen. Every frame carries
               its own floor mask under the picture (the film is 1600 x 1350; the bottom part, never shown, is the mask at
               half size: red ground floor, green first, blue roof annex, made by drawing the house again in flat colours),
               read on the graphics card, so the floor under the pointer lights to its exact outline on every frame (gold
               tint, gold edge) and shows its tip; a click or a scroll up opens its plan. Measured: 60 fps, none dropped,
               turning, dragging or pointing. The server answers byte-range requests, which a browser needs to play a film.
  Floor plans  plans\ with each room's shape and dot. A click opens the room's card, a double click goes in. "Go inside" opens
               the walkthrough at that room's stop, or "See pictures" (photos\) where it has none or its stop isn't made yet.
  Walkthrough  first floor; each stop has its pictures (the strip, bottom right; pictures\) and its detail dots. Scroll up goes
               back to the plan; the stair's "Ground floor" and "Roof" go to those plans.
  Questions, Book a visit (saved to data\visit-requests.json by tools\capture-server.js; private, never served),
  Whole house view: as on the live site.
  Brought closer to the live site (2026-12-04, owner: "make the renderd one as close to the live in terms of useablity and
  feel and visuality"; old code in Backups\Prototype 4 (rendered) code 2026-12-04):
    Look        live.css copied again: the liquid glass theme everywhere (pills, glass boxes), the minimap bottom left.
    Wheel/keys  as the live site: up steps in (house to the floor pointed at, plan to the room pointed at), down steps out
                (stop to plan, plan to house). Esc steps out; arrow up/down on the house and plans. Double click 450 ms.
    Minimap     minimap.js: bottom left, small until hovered, grey and gold, dot and view cone; the dot travels with each
                move's film; hovering lights the rooms you can go to, a click goes there. Drawn flat from content.js's room
                measurements (no 3D here), so it shows rooms and the stair rather than the live one's cut walls and furniture.
    Moves       in place of the live camera flights, the picture pushes in toward the floor or room picked (or pulls back
                when going out) under the veil, and the next picture settles in (app.js dissolve, FLY).
  Still not carried over: the opening drop from the sky, and stops on the ground floor and roof (both need new captures).

WHAT IS IN IT
  live.css, app.css, app.js               the live site's look and this site's engine (orbit, plans, cards, pictures, panels)
  minimap.js                              the walkthrough's floor plan minimap
  content.js                              the live site's rooms, floors and answers (copied; copy again if they change)
  orbit.mp4, orbit.json                   the orbit film with its masks (about 82 MB) and its data
                                          (made by captureExtras({ orbit: false, orbitVideo: true, plans: false, photos: false });
                                          the live page takes no mouse or keys while it is made)
  plans\, plans.json                      the floor plans and each room's shape, dot and stop
  photos\, photos.json                    every room's photos
  pictures\                               the stops' pictures (listed in tour.json with each stop's detail dots)
  site-data.js                            orbit.json, plans.json and photos.json as a script, for the page opened from the folder
  index.html, style.css, walkthrough.js   the player (made for the Bustan walkthrough)
  tour.json, tour.js                      the stops, the ways on and their videos
  shots\<stop>.jpg                        one 360° picture per stop (8192 x 4096)
  moves\<from>-to-<to>-<n>.mp4            the moves, 1280 x 720, 30 frames a second
  tools\                                  how they were made (not needed to play it)

THE MOVES (approved by the owner, 2026-12-01)
  Each move has one or two videos, by how far the way out lies from the stop's own view:
    within 45°   one video, starting on the stop's own view;
    45° to 90°   two: one from the stop's view, one facing the way out;
    beyond 90°   one, facing the way out: the picture first turns round to it, then the video plays.
  Whatever way the visitor is looking, the picture turns to the start of the nearest video first (never faster than
  55° a second at its quickest), then the video plays. A way behind the stop's view has its button in the bottom row.

MAKING THE ORBIT, PLANS AND PHOTOS AGAIN
  With the capture server running, open the live site at  homes/wareef-a28/index.html?tour=upperhall  and in that page:
    (0, eval)(await (await fetch('http://127.0.0.1:4193/script/extras')).text()); await captureExtras()
  (captureExtras({ orbit: false }) skips a part). Refresh the live page afterwards.

MAKING THEM AGAIN
  1. node "tools\capture-server.js"            (serves this folder and receives the pictures, port 4193)
  2. Open the live site:  http://localhost:4190/homes/wareef-a28/index.html?tour=upperhall
  3. In that page:  (0, eval)(await (await fetch('http://127.0.0.1:4193/script')).text()); await captureNoRender()
     captureNoRender({ only: ['bed03'] }) remakes one stop and the moves out of it; rooms: [...] sets the stops made.
  Frames go to tools\.frames only until each move is a video, then are deleted. There is no ffmpeg on this PC, so the
  frames are joined by the video encoder built into Blender (tools\make-video.py); Blender renders nothing.
