# VivaCheck landing page image update

This patch replaces the generated hero visual with a real Pexels workplace photograph and replaces the four low-resolution raster step illustrations with scalable SVG artwork.

## Apply

1. Stop the dev server with `Ctrl + C`.
2. Extract this ZIP into the existing `vivacheck-starter` project folder.
3. Allow the updated `app/page.tsx` and `app/globals.css` files to replace the existing ones.
4. Keep `.env.local` unchanged.
5. Restart with `npm run dev` and hard-refresh the browser (`Ctrl + Shift + R`).

No new npm dependencies are required.

## Image details

- Hero photo: Vitaly Gariev, [Young Man Using a Laptop in a Modern Office](https://www.pexels.com/photo/young-man-using-a-laptop-in-a-modern-office-22046198/), Pexels. The image is loaded directly from the Pexels CDN; the page includes a visible creator credit.
- Four workflow illustrations: original VivaCheck SVG artwork. They are vector assets and remain sharp at high-DPI and large display sizes.
