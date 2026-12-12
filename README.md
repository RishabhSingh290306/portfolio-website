# Rishabh Singh | Video Editing Portfolio

A static portfolio with a showreel, project playback, before-and-after color grading studies, an editing workflow, and contact links.

## Run locally

From the checkout root, start the server with Python 3.

```sh
python3 -m http.server 3000 --bind 0.0.0.0
```

Open the site's root page. For a quick smoke check from a second terminal, run `curl --fail --silent --show-error http://127.0.0.1:3000/ | rg -F 'id="hero-title"'`, or search for the same markup in the response with any HTTP client. Open the showreel and both vlogs in a browser to verify playback.

## Add your work

The featured reel, both vlogs, and the Securiverse vertical edits stream from Cloudinary. To swap a video, update its `href` and `data-poster` in `index.html`, along with the project thumbnail and the vertical preview’s `data-src` if present. The featured reel is linked from the clickable hero still and the hero play button. Update both links and the hero image when replacing it. Use `data-title` for the player title and update the associated project heading and accessible link label when renaming a reel.

The contact section links to Gmail and Instagram. To update either, change its destination and displayed address or handle together in `index.html`. The light and dark switch follows the browser preference until a visitor selects a theme, which is saved on that device.

## Edit the interactive sections

- Each vlog card lists hover preview times in seconds in `data-preview-times`. Keep its cover time last. The hover preview uses the card’s Cloudinary poster URL with a different time offset. The Behind the Cut notes are text inside each card.
- The miniplayer plays or pauses when the video is selected. Use its slider to seek. Existing timestamp links still open the matching video.
- Each color-grading study uses two exports of the same frame in `.grade-study` in `index.html`. Keep the exports aligned and at the same size so the divider compares the original and the final grade at the same point.
- The editing timeline below the gallery uses pairs of tabs and panels. Keep each tab’s `aria-controls` value aligned with its panel ID when editing the stages.
- The Contact photo card builds its full-body avatar in `contact-card.js` and loads the bundled Three.js renderer only when opened. Tap the face for a cheek rub or the hoodie for a wave. Four quick face taps trigger a tumble and recovery. Tap twice and hold the second tap to pick up the avatar, then drag and release to send him back. With the avatar focused, use G to pick up or release, the arrow keys to move, Enter or Space for the face reactions, and W for a wave. Three.js 0.183.2 is included under its MIT license in `assets/three-LICENSE.txt`. Browsers without WebGL use a still of the same avatar.
- The brief form populates a Gmail compose link addressed to the same account as the Gmail contact link. Update both addresses if the recipient changes.
