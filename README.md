# The Moorish Times

Front-end code the live site at moorishtimes.com loads. Nothing else belongs here: this repository is public.

- `scripts/`: site scripts, loaded from `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<commit sha>/<path>`.
- `styles/`: stylesheets, same URL shape.
- `pwa/`: manifests, service worker, icons and screenshots for the installable web app, served same-origin through the PWA worker.

A change goes live when the site's URLs are moved to the new commit. See `RELEASING.md`.
