PROTOTYPE 4 (RENDERED)
======================
(Renamed 2026-12-01 from "Wareef Walkthrough (no render)". The live 3D site is "Prototype 4 (live)".)

The Wareef A28 tour with no 3D: one 360° picture per stop and a video for each move, made from the live 3D site
(Prototype 4 (live)). All 19 of the live site's stops, 57 ways on and 67 filmed moves (2026-12-04).

OPEN IT
  Double-click "Start site.bat" (serves the folder at http://localhost:4193 and opens it). Opened straight from the
  folder (index.html) the floors do not light up: a page opened that way may not read its own films.

2026-12-04 PARITY WITH THE LIVE SITE (owner: "the goal for the rendered site is to be exactly like the live site but have
it pre rendered"; old code in Backups\Prototype 4 (rendered) 2026-12-04 before parity). See PARITY.md for each part.
  Page        the live page's markup, ids, texts and Arabic (arabic.js, the العربية toggle); live.css is its <style>.
  Orbit       orbit.mp4, 1600 x 1800: the picture on top, under it the floors' hit boxes (flat red/green/blue) and, per
              floor, the light the live glow adds (lit frame less unlit, in grey). app.js adds that light back in gold on
              the graphics card, fading as the live one does; tip, leader line and dot placed as the live ones
              (orbit.json tips, every degree). Made by tools\capture-flights.js (captureFlights()).
  Flights     flights\in-L-00.mp4 / out-L-00.mp4: the live flight from the orbit into floor L's plan and back, all
              from one angle, the street side (owner: "make it one angle to make the project as small as possible").
              A click turns the orbit the short way to that angle (never over ~52°/s), then the flight plays; the
              plan picture is the flight's last frame. flights.json lists them.
  Plan <-> stop and floor <-> floor: a plain fade (owner: "dont do flights in and out of rooms to floor plan keep those a
              fade in/out").
  Stops       the live ways on: dot + lit doorway (.tour-door, .tour-way), name after half a second; the stair's ways are
              Family Living and Roof Majlis as on the live site, opening those plans.

2026-12-04 ONE TO ONE WITH THE LIVE SITE (owner: "i want the site to be a one to one of the live version ... i shouldnt be
able to tell the differance"; code before it in Backups\Prototype 4 (rendered) 2026-12-04 before parity\*.before-*.js):
  Opening     flights\opening.mp4: the live drop from the sky, hold and lift into the orbit, with Skip to the house.
  Orbit       shown as the film itself, played by the browser (60 fps, none dropped); the drawn canvas goes over it only
              while a floor is lit or while turning by hand. It picks up speed by playing slower-to-full, not by seeking.
  Drag        scrub.mp4 (every 4th orbit frame, 1280 x 720, each frame whole on its own) read straight from the file and
              decoded by the browser's video decoder (scrub.js, WebCodecs, ~5 ms a frame), neighbouring frames blended.
              Seeking the orbit film took 40-130 ms a step and froze the drag. Measured now: worst frame 21 ms.
  Into a floor a quick turn of 0.45-0.7 s (owner: "the first of the two movements should be fast") from scrub.mp4, then
              the flight, shown only from its first frame (no gap), placed frame by frame as each goes up. The flights
              were filmed again: the old ones had black frames (the capture read the 3D canvas after it was cleared).
  Out of one  its flight and the orbit frame it lands on are made ready while the plan is open; it starts at once.
  Plan        sized as the live plan is (by the screen's height, sides cropped on a narrower screen); the live dots only
              (no guard's rooms or parking court).
  Lit floor   only the gold is drawn, added over the playing film; the floor under the pointer is read back without
              waiting on the graphics card (WebGL 2), which had cost ~10 ms a time.
  Stops       all 19; double click a room goes to its stop; Start walkthrough starts outside; Walk through this floor
              starts at the picked stop, else the upper hall or the living room; Leave the tour in the street.
  Arrows      left/right step through the stop's pictures, as live; they no longer turn the view.
  Dots        no detail dot near a button or over a doorway, as live.
  Minimap     the live minimap's own plan of each floor (minimap\floor-<level>.png, saved from the live page).
  Still different: see PARITY.md.

2026-12-05 ORBIT SMOOTHNESS (owner: "the orbit is still lagy"; "it's sometimes blurry, when I drag it it freezes and
lags"; "it also freezes when I drag across some points"; old files in Backups\Prototype 4 (rendered) 2026-12-05 before
orbit fixes). The old orbit film carried the floors' masks and glows under its picture (1600 x 1800), so the browser
decoded, and handed the graphics card, twice what it showed. Now (made by tools\remake-orbit.js and make-masks.js):
  orbit.mp4        the picture only, 1600 x 900, 60 fps, a key frame every 12
  orbit-tiles.mp4  the masks and glows (1600 x 900), every 2nd frame, each frame whole; decoded straight from the file
                   (scrub.js, window.Tiles) only while a floor glows
  orbit-masks.bin  the floors' hit boxes for every 2nd frame as runs along each row: the floor under the pointer is found
                   at once, without asking the graphics card (each read back cost 5-10 ms)
  scrub.mp4        the drag film, now 1600 x 900 (was 1280 x 720), drawn at the screen's own pixels: as sharp as the film
  After a drag     the coast's invisible tail is cut, and the film takes over only once its frame is up (no freeze when
                   the turn picks up again).
  Measured (1530 x 790, this laptop), slow frames (over 20 ms) / worst frame, before -> after:
    idle 0 / 19 ms -> 0 / 17 ms;  pointing at floors 15 / 153 ms -> 0 / 17 ms;  dragging 1 / 200 ms -> 0 / 17 ms;
    after letting go: the film takes over 33-67 ms after the turn stops (was forced at the restart, a 0.2 s freeze),
    the turn picks up again with 0 slow frames;  whole circle dragged both ways, slow and fast 1 / 67 ms -> 0 / 17 ms.

2026-12-05 ORBIT AS ONE VIDEO, MASKS DRAWN LIVE (owner: "I want the orbit to be a video that is rendered like the rest of
the site. The drag is fast-forwarding and/or reversing the video. Load that video when the site starts, fully. Masks render
normally, live; same with the fog for the rooms and the highlights for the node buttons."; old files in Backups\Prototype 4
(rendered) 2026-12-05 before orbit video and live masks). Replaces the 2026-12-05 orbit smoothness files above
(scrub.mp4, scrub.js, orbit-tiles.mp4, orbit-masks.bin and tools\make-masks.js went to the Recycle Bin).
  Orbit        orbit.mp4, and orbit-reverse.mp4: the same frames in the opposite order (tools\make-reverse.js, nothing
               rendered anew). Both are fetched whole at the start (the loading bar shows it) and played from memory.
  Drag         only changes how fast and which way the film plays: forward plays orbit.mp4 faster (playbackRate from the
               drag's speed), back plays orbit-reverse.mp4; at a change of direction the other film is put on the same frame
               and swapped in. No seeking while turning. After letting go it coasts down, waits 4 s, picks up over 2 s.
               Top speed 6x (measured here: the film keeps time to 4x, 5.9 of 6x, falls behind past that).
  Live 3D      live3d.js loads the live site's own model (models\house.glb, env.glb, model.json) with Three.js r147, and a
               camera lined up with the film frame on screen (worst 2.9 px off). From it, as the live site draws them:
                 the lit floor (gold glow, brighter glass, gold band; brightness matched to the old filmed glow),
                 the floor under the pointer (a raycast at the live hit boxes) and the tip's anchor,
                 the plan's room mist (with the plan's camera, lined up with the plan picture to under 0.01 px),
                 the stops' lit doorways (each doorway's corners projected with the stop's camera; the same as before to
                 within 1 px).
               All of it is made, and drawn once unseen, while the loading screen is up (about 0.8 s here), so nothing
               stops the film the first time a floor or room is pointed at.
  Measured (1600 x 900, this laptop's Intel HD 620, headless Edge): idle 60 fps; pointing at a floor 57 fps (the glow
  6 ms a frame); fast drags both ways, quick flips, slow drags: no frame over 61 ms; into a floor, a room pointed at, and back: worst 139 ms (on arriving at the plan).
  (The drag and the quick turn below were changed again the same day: see SCRUB FROM ANYWHERE.)

2026-12-05 SCRUB BAR (owner: "add a scrub"; the drag on the house stays as it is; old files in Backups\Prototype 4
(rendered) 2026-12-05 before orbit scrub): a liquid glass bar bottom centre, just above Start walkthrough, only at the
orbit. Its handle stands at the film's angle and moves as the house turns; dragging it puts orbit.mp4 on that angle (one
seek at a time, always to the latest place asked for). After letting go the turn waits 4 s and picks up over 2 s.
Always left to right, in Arabic too. Measured (fast sweeps across the whole bar and back): a seek 7 ms typical, 35 ms
worst, no frame over 50 ms, lands on the exact frame asked for.

2026-12-05 SCRUB FROM ANYWHERE (owner: "make the scrub interactable from anywhere so if i click and drag it works even if
not on the scrub"; old files in Backups\Prototype 4 (rendered) 2026-12-05 before scrub from anywhere): a click and drag
anywhere on the orbit moves the scrub bar's handle by the drag's own distance (the bar's width is a whole turn), and the
film jumps to that angle; it replaces the fast-forward / reverse drag. A click without a drag still opens the floor
under the pointer; buttons and panels keep their own clicks. The quick turn before a floor's flight is scrubbed the same
way (0.45 s near, 0.7 s from the far side; measured 0.58 s and 0.78 s from click to the flight's first frame).
orbit-reverse.mp4 is no longer used and went to the Recycle Bin (tools\make-reverse.js can make it again).
Measured (fast drags both ways, quick flips, slow drags): a seek 8 ms typical, 40 ms worst, no frame over 50 ms.

2026-12-05 EASED SCRUB (owner: "add the easing"; old files in Backups\Prototype 4 (rendered) 2026-12-05 before eased scrub
and 60 fps moves): a drag anywhere and the scrub bar now set where the turn is going, and the film follows as the live
site's OrbitControls damping does (0.05 of what is left each 60th of a second, frame-rate independent), coasting to a stop
after letting go; the bar's handle follows the eased angle. One seek at a time, always to the newest frame. Same
sensitivity as before (the bar's width is a whole turn). The 4 s wait before the slow turn counts from the coast's end.
Measured, median step per shown frame, before -> after: drag anywhere 3.7/9.9/~20 deg -> 3.6/7.3/8.8 deg at 300/800/1600
px/s; scrub bar 3.2/4.2/4.9 deg after. 58-60 new frames a second, worst gap 50 ms, no freezes.

2026-12-05 SMOOTHER ORBIT (owner: "do one to four now, also make the pause after gliding less 1-2 secs max"; old files
in Backups\Prototype 4 (rendered) 2026-12-05 before smoother orbit and gpu): a drag anywhere turns as the live site's
OrbitControls (one stage height = one turn, 0.46 deg a pixel at 790 px; the bar keeps its width = one turn); the turn is
capped at 5 deg per shown frame; a slight motion blur on fast turns (#orbit-blur, a 400 x 225 canvas over the film
blending the last pictures, up to 55 % over the film, none under 1.5 deg a frame); the wait before the slow turn
1.5 s (was 4 s). Measured, median step per shown frame at 300/800/1600 px/s: drag anywhere 2.2/4.6-4.9/5.0 deg (was
3.6/7.3/8.8), scrub bar 2.9/4.8/4.6 deg; 49-57 new frames a second, worst gap 66 ms. The blur costs nothing measurable at
400 x 225 (an 800 x 450 one cost about 8 frames a second and some 130-370 ms stalls). Brave on the AMD R7 M440: left to
the owner (Windows Settings > Display > Graphics settings).

2026-12-05 MORE EASING, NO BLUR (owner: "make it ease more i feel like its the same also remove the blur", "the coast isn't an issue"; old files in Backups\Prototype 4 (rendered) 2026-12-05 before more easing, no blur): while the hand drags (anywhere or on the bar) the film catches up 0.03 of what is left each 60th of a second (was 0.05); the coast after letting go is unchanged (0.05). The motion blur is gone. Measured, median step per shown frame at 300/800/1600 px/s: drag anywhere 1.9/3.3/3.2 deg, bar 2.3/2.9/2.7 deg; 58-60 new frames a second, worst gap 34 ms.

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
    Moves       (replaced 2026-12-04 by the flights and fades above.)
  (The opening and the ground floor and roof stops were added later the same day, above.)

WHAT IS IN IT
  live.css, app.css, app.js               the live site's look and this site's engine (orbit, plans, cards, pictures, panels)
  minimap.js, minimap\                    the walkthrough's floor plan minimap and the live minimap's floor pictures
  live3d.js, models\                      the live site's model, drawn live for the lit floors, room mist and doorways
  flights\, flights.json                  the flights into and out of each floor, and the opening (opening.mp4)
  content.js                              the live site's rooms, floors and answers (copied; copy again if they change)
  orbit.mp4, orbit.json                   the orbit film (43 MB; until 2026-12-05 with its masks under it) and its data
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
  Whatever way the visitor is looking, the picture turns to the start of the nearest video first, then the video plays.
  Since 2026-12-05 (owner: the first part "is still too slow") that turn is the quick one used before a floor's flight:
  0.45 s up to 0.7 s for a half turn, shorter for a few degrees (walkthrough.js turnTo); it was held under 55° a second. A way behind the stop's view has its button in the bottom row.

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

2026-12-05 FLOOR TO FLOOR FILMS, ORBIT 480p 120 fps (owner: "render the transitions between floors and if they are rendered use them also render the house orbit at 480p and twice the frame rate"; old files in Backups\Prototype 4 (rendered) 2026-12-05 before 480p 120 fps orbit and floor films):
  Floor to floor  flights\switch-<from>-<to>.mp4, all six pairs (1600 x 900, 60 fps, 0.73-0.75 s, about 0.5 MB each): the
                  live switchFloor glide filmed (tools\capture-flights.js, switches), the old plan's still fading off it.
                  Each starts on the plan on screen and ends on the other plan's picture (mean difference 2.3-5.5 of
                  255). The floor buttons play them; a fade if one is missing. Plan <-> stop stays a fade.
  Orbit           orbit.mp4 now 854 x 480, 120 fps, 6480 frames, 54 s round (drawn at 1600 x 900 and made smaller;
                  a key frame every 12; 24 MB, was 43 MB). The slow turn is stepped a frame at a time (a seek each
                  screen frame), as the scrub: played, the 120 fps film showed only about 30 pictures a second.
                  Measured: slow turn 60 pictures a second, none dropped; fast scrubs 60 new pictures a second, worst gap
                  33 ms; step per picture 1.9/3.4/3.2 deg (drag anywhere) at 300/800/1600 px/s.

2026-12-06 LIGHTER LIVE DRAWING (owner: why isn't it a constant 60 fps; old file in Backups\Prototype 4 (rendered) 2026-12-06 before lighter live drawing): live3d.js draws the lit floor at one canvas pixel per CSS pixel (was the screen's 1.25; the orbit film is only 854 x 480) and the plan's room mist at 0.75 (soft anyway). Moves stay 30 fps films until re-filmed at 60 (capture-in-wareef.js fps = 30).

2026-12-05 NEXT STEPS LOADED AHEAD (owner: "make the process of loading potential next steps in the meantime"; old files in Backups\Prototype 4 (rendered) 2026-12-05 before loading next steps ahead):
  At a stop     once it is on screen, one piece at a time and only while nothing moves: the move films out of it (files kept
                in memory, players ready on their first frame), then the 360 pictures of the stops they lead to, decoded off
                the page's thread and handed to the graphics card 64 rows a frame. A move waits for its next picture before
                its film starts (never uploads during the film). Up to 8 pictures stay on the card.
  On a plan     the floor's stop picture files fetched into memory; the Walk through start stop (and a room pointed at) made
                ready; the floor-to-floor films kept in memory.
  Orbit         after the opening, the floor flights and floor-to-floor films kept in memory, one at a time.
  Also          the floor glow is off as a flight starts; the plan's blurred ground is blurred once into a 200 px picture
                (was a 28 px CSS blur redone each frame); the server no longer stops when a page cuts a film short.
  Measured (this laptop): entering a stop 0.28 s, worst frame 118-394 ms (was a 1.8 s freeze); a move starts with a
  worst frame of about 20 ms (was up to 2.9 s), arrives with 25-35 ms (was 300-650 ms); idle at a stop 120-250 ms worst
  while loading (was 0.8-2.4 s); a move 60 page fps, film 26 of 30 (was 30 / 23); flight into a floor 58 page fps (was 40).

2026-12-10 SMOOTHNESS (owner: "continue", from the 2026-12-09 measurements; old files in Backups\Prototype 4 (rendered)\2026-12-09
smoothness\: "before orbit keyframes", "before room card pop", "before freeze fixes"; the measuring tools in its measuring\):
  Orbit        orbit.mp4 re-packed from its own frames (reencode-orbit.py, Blender's encoder, nothing rendered): same 854 x 480,
               120 fps, 6480 frames, a key frame every 4 (was 12); 43 MB (was 24). Each seek decodes at most 3 frames:
               seek time p95 36 -> 16 ms, worst 96 -> 18 ms (bench). Frames match the old film (mean difference ~1 of 255).
  Pictures     a stop's 360 picture goes to the graphics card in bands (128 rows a frame quietly, 256 when needed now), each
               band cut and flipped off the page's thread (walkthrough.js loadPicture). Before: the whole picture flipped on
               the page's thread (~150 ms per picture readied on a plan), a first strip copy through a 2D canvas (135-445
               ms), or the whole picture at once when needed (250-450 ms, entering a stop and on trips).
  Room card    shown once, all but invisible, under the loading screen, so the first card opened no longer stalls; and it
               pops up (200 ms, from 0.92 with a slight overshoot as it fades in), on the click's own frame (also on the live
               site, tour.js popRoomCard).
  Plans        each plan picture is decoded off the page's thread and its blurred ground encoded with toBlob (toDataURL
               held the page ~130 ms).
  Stress test  4 minutes of fast random input (drags, wheel, Esc, floor buttons, rooms, cards, doors, minimap): no errors,
               no stuck moves, memory steady (8 -> 11 MB).
  Still open   the floor-out flight still drops frames (about 40 of 153 in the last run); short freezes of 100-270 ms with
               almost no script in them (the graphics card busy) remain on plans and moves.
  Way out (later 2026-12-10, owner: the floor-out film drops frames): the Orbit button plays the way out at 1/0.6 of its
               time, so the 60 fps film ran 1.67 times as fast and a 60 Hz screen showed only some of its frames, unevenly.
               Each out film now has a hurried copy, flights\out-L-00-fast.mp4 (92 of its frames picked evenly, first and
               last kept, joined at 60 fps; tools\make-hurried.py, then make-video.py; nothing rendered), played at normal
               speed (flights.json outFast). The wheel and Esc keep the full film. Frames reaching the screen, per floor:
               77 / 46 / 49 of about 90 before -> 88 / 90 / 87 of 92. Quiet picture loading also waits while any flight plays.

2026-12-12 ORBIT BACK AT 1600 x 900 (owner: "rerender the orbit at the normal resolution and make sure its first frame is
  the same as the last frame of the start drop", "use the good gpu"; old files in Backups\Prototype 4 (rendered) 2026-12-12
  before 1600 orbit\): orbit.mp4 filmed again from the live site on the AMD Radeon R7 M440 (Edge set to it in Windows'
  per-app graphics preference, launched with --force_high_performance_gpu; checked in the page: ANGLE AMD Radeon R7
  M440): 1600 x 900, 120 fps, 6480 frames, 54 s round, a key frame every 4 (captureFlights({ orbit: false, flights:
  false, picture: { width: 1600, height: 900, fps: 120, frames: 6480, gop: 4, name: 'orbit' } })). 117 MB (was 43 MB at
  854 x 480), still fetched whole at the start. (Made 60 fps on 2026-12-13, see ORBIT LAG AT 1600 x 900.) Frame 0 is still the street side, so the flights, tips and live3d.js
  angles are unchanged; the opening hands over at its endTime (3.9273 s = orbit frame 471). Seam checked by decoding
  both films: the opening's last frame against orbit frames 469-473, best match frame 471, mean difference 2.4 of 255
  (compression noise), 0 px shift. orbit.json / site-data.js videoWidth x videoHeight = 1600 x 900.

2026-12-13 ORBIT LAG AT 1600 x 900 (owner: "the orbit is lagging now, fix it", "the frame reverts when the masks apply";
  the 120 fps 1600 x 900 film is kept as Backups\Prototype 4 (rendered) 2026-12-12 before 1600 orbit\orbit-1600x900-120fps.mp4).
  Cause: the slow turn stepped the film with a seek every screen frame; at 1600 x 900 a seek takes ~42-55 ms (was ~16 ms at
  854 x 480), so only ~24 pictures a second reached the screen. Now:
  Film         orbit.mp4 = every 2nd frame of the 120 fps capture (nothing rendered anew): 1600 x 900, 60 fps, 3240 frames,
               a key frame every 2, 115 MB. orbit.json / site-data.js fps 60, frames 3240, perDegree 9.
  Slow turn    played by the browser again (playbackRate eases 0 -> 1 over 2 s), not stepped. Still only while the window
               is focused. 120 fps played gave ~50 pictures a second with drops; 60 fps plays at 57-58.
  Masks        the film time, glow and tip are taken only from the frame actually on screen (requestVideoFrameCallback),
               no longer from a seek's end, which ran ahead and then got pulled back (measured 47 steps back in 12 s -> 0).
  Flight load  the flight into a floor is readied only after the pointer rests 350 ms on that floor (a still pointer over
               the turning house loaded 12 flight films in 9 s -> 3; worst screen frame 335 -> 67 ms).
  Seam         the opening now hands over at 3.9333 s = orbit frame 236 (nearest 60 fps frame to the drop's end; 120 fps
               frame 471 is between 60 fps frames): mean difference 3.0 of 255, 0 px shift, best of frames 234-238.
  Measured in Brave on the Radeon R7 M440 (what Brave picks by default here): slow turn 58 pictures a second; pointing at a
  floor while it turns 46-48; a floor lit 53. Still slow: a drag gets 17-19 pictures a second, since every seek costs
  ~50 ms on the Radeon at this size, key frame or not. On the Intel HD 620 (brave --force_low_power_gpu) drags got 46,
  but a lit floor while turning dropped to 35-41.

2026-12-13 DRAG COPY (owner: "we need a work around for this"): as YouTube shows small previews while its bar is dragged,
  orbit-drag.mp4 (the same 1600 x 900 frames made 854 x 480, 60 fps, key frame every 2, 47 MB; make-video.py now takes an
  optional output size and scales the frames by the strip's transform: the first encode used fit_method='FIT', which
  Blender ignored, so the copy was a crop of the middle and a drag zoomed in; owner: "can you not make it zoom in".
  Checked against orbit.mp4 at 9 frames round the turn: mean difference 2-3 of 255) is fetched whole at the start with orbit.mp4 and laid over it (#orbit-drag-video). A drag
  anywhere, the scrub bar, the coast and the quick turn before a floor's flight jump through the copy (~16 ms a jump);
  once the turn stops the sharp film is put on that frame and the copy is taken off as soon as that frame is on screen.
  The slow turn and anything still always show the sharp film. orbit.json "drag".
  Measured in Brave on the Radeon R7 M440: drags 48-50 pictures a second (was 17-19), no screen frame over 19 ms;
  pointing at a floor while it turns 53; a floor lit 50; slow turn 58. On the Intel HD 620 with the copy: drags 45-47
  but a floor lit only ~37 with many late frames, so Brave stays on the Radeon (Windows graphics preference for
  brave.exe = high performance, which overrides Brave's own choice).
  Only the orbit jumps around inside a film; the moves, flights, floor switches and opening rewind once and play forward.

2026-12-12 PHOTOREAL PLANS (owner: "implement them on the rendered site", "dont re render"): plans\floor-0/1/2.jpg are the
  path-traced golden-hour plans from Panorama Render (renders\groundplan/firstplan/secondplan-final.jpg), 3200 x 1800.
  Each is scaled and placed so its floor level matches this site's plan camera (live3d.js posePlan with its fitted
  shift): 51.6 / 59.0 / 63.7 px a metre at 1600 x 900, world (0, 0) at (803, 501) / (917, 508) / (861, 512). The room
  outlines, dots and mist line up (checked on each floor). The thin top strip the renders do not cover is mirrored.
  The floor flights still end on the old-style frame, then the plan picture takes over. Old pictures:
  Backups\Prototype 4 (rendered) 2026-12-12 before photoreal plans\plans\.

2026-12-18 PHOTOREAL GROUND FLOOR + FILES BY FLOOR (owner's email "Wareef | Ground Floor - Photorealistic Test Package")
  Panoramas   outside, hall, majlis, dining, courtyard, living, garden are now the photoreal ones (2048 x 1024, made from
              the stops' own views; tour.json marks them photoreal and phoneImage = the same file, no phone copy).
  Moves       outside->hall, hall->majlis, majlis->dining, dining->courtyard, courtyard->living, living->garden are the
              photoreal clips (1774 x 888, 30 fps, flat 2:1: they start on the whole panorama and end on the next one), so
              walkthrough.js fades them in and out (0.45 s) instead of cutting. Phone copies 854 x 428 in moves/phone/.
  Folders     shots/, shots/phone/, moves/, moves/phone/, pictures/ and photos/ each hold 0-ground, 1-first, 2-roof
              (a move goes in the floor it leaves from).
  Removed     unused: 7 moves with no way any more (hall->courtyard, hall->living, living->courtyard, majlis->courtyard,
              majlis->living, majlis->outside x2) and their phone copies, ui/facade.jpg, ui/opening-first.jpg, the old
              path-traced photoreal/dining.jpg and photoreal/outside.jpg (photoreal/roofterrace.jpg stays, with its switch).
              All are in git history.
