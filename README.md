# Deora Glass

A full-stack glass storefront with a responsive catalog, interactive 3D product previews, services and WhatsApp project enquiries.

## Run locally

Install Node.js 20 or later. The storefront has no runtime package dependencies.

```powershell
Copy-Item .env.example .env
node server.mjs
```

Open [http://localhost:3000](http://localhost:3000). Set `PORT` in `.env` to use another port. `npm start` and `npm run dev` are also available when npm is installed.

## WhatsApp and business details

Set `WHATSAPP_NUMBER` in `.env` to the business number with its country code, using digits only. With no number configured, WhatsApp opens contact selection with the enquiry prefilled. The visitor must select the business contact and send the message.

`BUSINESS_LOCATION` controls the location shown on the site. Jodhpur, Rajasthan is a starting value based on a public Deora Glass directory listing. Confirm the business location, catalog, service descriptions and indicative specifications before publishing.

Enquiries are saved as one JSON object per line in `data/inquiries.jsonl` when the visitor continues. Set `INQUIRY_DIR` to change the directory. The visitor reviews and sends the message in WhatsApp. The saved record does not confirm that a WhatsApp message was sent. For a hosted deployment, use a persistent writable volume for this directory and arrange a retention process for customer information.

## Catalog and services

Edit `data/catalog.json` to change categories, product types, descriptions and applications. Edit `data/services.json` to change services. Restart the server after editing these files. Product images are in `public/assets`. The 3D viewer supports dragging, keyboard rotation, zoom and reset. Its models are illustrative material samples.

The server exposes `GET /api/catalog` with `category`, `type` and `q` filters, `GET /api/products/:id`, `GET /api/services`, `GET /api/config` and `POST /api/inquiries`.

## Verification

```powershell
node --test
```

The tests start a temporary local server and save test enquiries in a temporary directory.

## Regenerate studio illustrations

The included renderer creates original glass sample illustrations. To regenerate the WebP assets, install Sharp for the rendering step and run the script.

```powershell
npm install --no-save sharp
npm run render
```

Without Sharp, the renderer writes PNG previews to `tools/generated`.

## Credits

- Hero photograph by [Sebastian Schuster on Unsplash](https://unsplash.com/photos/distorted-reflections-on-a-grid-like-building-facade-o490X-tYJeY), cropped and color-graded.
- Façade photograph by [Sebastian Schuster on Unsplash](https://unsplash.com/photos/modern-building-with-reflective-blue-glass-facade-uvFmI99WV8Q), resized and color-adjusted.
- [Unsplash License](https://unsplash.com/license).
- Manrope and Cormorant Garamond are distributed under the SIL Open Font License. License files are in `public/assets`.
- Glass sample illustrations and the Deora Glass mark were created for this storefront.
- Location reference for the initial setting is the [Deora Glass directory listing](https://www.justdial.com/Jodhpur/Deora-Glass-Near-Nagori-Gate-Mahamandir/0291PX291-X291-110812162500-T8S3_BZDET).
