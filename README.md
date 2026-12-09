# Rishabh Singh | Video Editing Portfolio

A static portfolio with a showreel, project playback, an editor profile, and an Instagram contact link.

## Run locally

From the checkout root, start the server with Python 3.

```sh
python3 -m http.server 3000 --bind 0.0.0.0
```

Open the site's root page. For a quick smoke check from a second terminal, run `curl --fail --silent --show-error http://127.0.0.1:3000/ | rg -F 'id="hero-title"'`, or search for the same markup in the response with any HTTP client. Open the showreel and both vlogs in a browser to verify playback.

## Add your work

The featured reel and both vlogs stream from Cloudinary, so visitors need an internet connection for videos and thumbnails. To swap a video, update its `href` and `data-poster` in `index.html`, along with the project thumbnail. The featured reel is linked from the clickable hero still and the hero play button. Update both links and the hero image when replacing it. Use `data-title` for the player title and update the associated project heading and accessible link label when renaming a reel.

The contact section links to Gmail and Instagram. To update either, change its destination and displayed address or handle together in `index.html`. The light and dark switch follows the browser preference until a visitor selects a theme, which is saved on that device.

## Edit the interactive sections

- Each vlog card lists hover preview times in seconds in `data-preview-times`. Keep its cover time last. The hover preview uses the card’s Cloudinary poster URL with a different time offset. The Behind the Cut notes are text inside each card.
- Existing timestamp links still open the matching video. Keep each clip’s `data-video-id` stable so those links keep working.
- The editing timeline in About uses pairs of tabs and panels. Keep each tab’s `aria-controls` value aligned with its panel ID when editing the stages.
- The Contact photo card builds its avatar in `contact-card.js` and loads the bundled Three.js renderer only when opened. Three.js 0.183.2 is included under its MIT license in `assets/three-LICENSE.txt`. Browsers without WebGL use the rendered contact avatar.
- Avatar chat uses the built-in replies in `avatar-chat.js`. The microphone and read-aloud options appear on supporting browsers and require a visitor action. A dictated question remains in the input until the visitor sends it.
- The brief form populates a Gmail compose link addressed to the same account as the Gmail contact link. Update both addresses if the recipient changes.
