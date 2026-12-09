# Rishabh Singh | Video Editing Portfolio

A static portfolio with a showreel, project playback, an editor profile, and an Instagram contact link.

## Run locally

From the checkout root, start the server with Python 3.

```sh
python3 -m http.server 8000 --bind 0.0.0.0
```

Open the site's root page. For a quick smoke check from a second terminal, run `curl --fail --silent --show-error http://127.0.0.1:8000/ | rg -F 'Cut to'`, or search for the same text in the response with any HTTP client. Open the reel and both project videos in a browser to verify playback.

## Add your work

The showreel and two project videos are silent sample clips made from generated stills. To replace the reel, update the showreel link's `href`, `data-video`, and `data-poster` in `index.html`. For each project, update the same attributes along with its thumbnail, title, accessible play label, and description. Remove the sample labels and update the shared video caption once the real projects are in place. If a video includes speech, add a captions track.

The contact button links to `@rishi2903_` on Instagram. Edit the link and handle in the contact section if your account changes.
