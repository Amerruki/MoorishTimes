# Releasing

The live site loads these files from jsDelivr pinned to a full 40-character commit SHA of this repo. A change goes live only when the URL in the site's custom code is changed to the SHA of a commit that contains it. Nothing in this repo edits Webflow.

## What the site loads

`<sha>` is the full commit SHA each URL is pinned to. Read the current pins from the page source of the live site.

| Role | Where | URL |
| --- | --- | --- |
| Cookie banner, and the cookie pop-up of the privacy page | Every page | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishCookie.js` |
| Pagination | Every page | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishPaginate.js` |
| Comment counts | Every page | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishQus.js` |
| Reading progress | Every page | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishProgress.js` |
| News list | News page, after pagination | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishWire.js` |
| Page not found | 404 page, before the closing body tag | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishFound.js` |
| In-browser agent tools | Every page | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishWebMCP.js` |
| Gallery | Article and news templates | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishGallery.js` |
| Gallery stylesheet | Same article and news templates, plus the archives template | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/styles/mt-gallery.css` |
| Article page | Article template, after the gallery | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishArticle.js` |
| Daily passage | Inside the Daily Passage component (homepage, news and article templates) | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishPassage.js` |
| X posts | Article, news and archives templates, before the closing body tag, with `data-cfasync="false"` | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishPosts.js` |
| Share button | Article and news templates, before the closing body tag | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishShare.js` |
| Article page stylesheet | Article template, after the gallery stylesheet | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/styles/mt-article.css` |
| Short logo in the chapter bar | Fetched by `MoorishArticle.js`, from the script's own release | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/styles/mt-logo.svg` |
| List stylesheet | Articles, author and search pages, page head | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/styles/mt-lists.css` |
| Section and tag stylesheet | Category and tag pages, page head | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/styles/mt-fronts.css` |
| Arabic edition stylesheet | Arabic pages, page head | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/styles/mt-arabic.css` |
| Arabic edition dates | Arabic pages, page head, before the other scripts | `https://cdn.jsdelivr.net/gh/amerruki/MoorishTimes@<sha>/scripts/MoorishArabic.js` |

On the article template, the gallery and article scripts load with `data-cfasync="false"`, without `defer`, and are preloaded in the page head at the same URLs: move the pin in both places. That way the galleries are built before the reader gets to them. The contents box and the reading time come written in the page; the article script only follows the reader through them.

The news list's day headings and filters, the 404 page's search field and the footer's line on the Dock also come written in the page, marked `data-sent`, so nothing appears after the first paint. The script puts its own part in the place of the one that came, in one go. Change the words or the markup on both sides.

Disqus `count.js` is Disqus, not this repo.

The short words the scripts write (Share, Contents, Show comments, See all and so on) can be set on the site: each script first looks for an element with `data-mt-word="<name>"` and uses the word in its `data-text`, in the page's language. The elements stay empty, so the site's own search does not index the words. Without one, or with an empty one, it writes the word in its own file.

### PWA and push (not a Webflow script URL)

The footer loads `/pwa/app.js`, not jsDelivr. `/sw.js` is same-origin too. The worker that proxies these files is not in this repo. It pins one commit of this repo, and its `/pwa/release.json` announces that pin. Push display, offline copies and the offline page live in `pwa/sw.js`. Tests: `node --test pwa/sw.test.js`.

### Native features

The site head loads `/pwa/native/native.js`, `print.css`, `contrast.css` and the two `search-*.xml` files from `pwa/native/`, through the same worker and the same pin. Moving the pin releases them; no Webflow change is needed. Each feature in `native.js` is a name, a test and a run in the `FEATURES` list. `window.mtNative` on any page lists what is on, off and broken there. Tests: `node --test pwa/native/native.test.js`.

`search.js` answers in the search boxes while the reader types: `native.js` fetches it when a box is first used, and at once on the search page. It asks `api.moorish.app` directly, because each reader has their own allowance there. `facing.js` lays an article out on a phone that folds like a book, and `star.js` shows the star as an object on the About page: it is switched off, and comes back with a `star` line in the list at the end of `native.js`. `native.js` fetches each one only where it is used. `star.bin` is the star's shape for the page, `star.usdz` the same shape for the camera on an iPhone or iPad, and `star.webp` the still picture shown before it and where a browser cannot draw it. Change the three together.

In the manifests, Android takes the smallest maskable icon that is large enough. The launcher asks for 332 pixels at most and gets the letters; on a sharp screen the opening screen asks for more and gets `opening-star`. Add no maskable size above 332 with letters.

Safari wants the opposite: a Mac puts the largest maskable icon in the Dock. The worker sends it `manifest.<language>.safari.webmanifest`, the same file with other icons. Change both files of a language together; `node --test pwa/manifest.test.js` compares them.

The manifests also carry what only an installed copy uses. `share_target` opens `pwa/tip.html`, a short form whose answer the same worker hands to the newsroom's inbox. `display_override` puts the header in the title bar on a computer. The styles for it, the back arrow and the room behind an iPhone's clock come written in the page, so nothing is added to the bar after the first paint: no script here adds them. The same goes for an article's text at the size the reader chose on the phone or in the browser. `widgets` is the Windows 11 widget: its card is `pwa/widgets/latest.json`, its data comes from `widgetData` in `sw.js`, and `pwa/screenshots/widget-*.png` are its previews, 300 by 304 at twice the size.

What an iPhone or a Mac copies when the site is installed (icon, name, opening screen, shortcuts) stays as it was that day. Shortcuts open `/pwa/go/<name>`, which the worker redirects, so a page can move without breaking them. `pwa/icons/open-<width>x<height>.png` are the iPhone and iPad opening screens, one per screen size in pixels; a new screen size needs a new pair.

## Release a change

1. Merge the change to `main` and take the full SHA of the commit on `main`:

   ```bash
   git fetch origin
   git rev-parse origin/main
   ```

   Use all 40 characters. A short SHA is not a pin.

2. Confirm each URL you are about to change returns 200 at that SHA and that its body matches the blob in the commit (`git rev-parse <sha>:scripts/MoorishCookie.js` and so on). The first request for a new SHA can be slow while jsDelivr fetches the commit.

3. In Webflow, change the SHA in the URL of each file the change touched, in the custom code of the pages or templates the table names, and publish the site.

4. Load a live page and confirm it requests the new URL.

A commit URL is not an alias: jsDelivr stores the bytes it first served for that SHA and keeps serving them. A release needs no CDN purge, and a published file never changes under the site. To change a file again, release a new commit; to roll back, point the URL back at the previous SHA.
