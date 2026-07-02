OFFLINE FALLBACK FOR ACT 2 (Three.js)
=====================================

Act 1 works with NO internet and NO files here.
Act 2 needs the Three.js library. Normally it loads from a CDN, but if the
exam room has no internet, put an offline copy of Three.js in THIS folder.

STEPS (do this once at home, with internet):

1. Open this link in your browser:
   https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js

2. Save it (Ctrl+S) as a file named EXACTLY:
   three.min.js

3. Make sure the saved file sits here, i.e. the path is:
   vendor/three.min.js   (next to index.html's vendor folder)

That's it. The loader in index.html automatically falls back to this local
file if all the CDNs fail, so both acts will then run completely offline.

To TEST offline: turn off Wi-Fi, open index.html, click through to Act 2, and
confirm the 3D copper coil appears. If it does, you're safe for the practical.

(Version note: the project is built and tested against Three.js r128, which
exposes a global "THREE" object. Use that version for the vendored file.)
