# Deployment

Run commands from the project directory containing `server.mjs`.

## Local preview

Node.js 20 or later is sufficient. Start the storefront with

```powershell
node server.mjs
```

Open http://localhost:3000. Run the tests with `node --test tests/catalog.test.mjs`.

## Container

With Docker installed, build and run the image using

```powershell
docker build -f tools/Dockerfile -t deora-glass .
docker run --name deora-glass -p 3000:3000 -v deora-inquiries:/var/lib/deora/inquiries deora-glass
```

Set `WHATSAPP_NUMBER` to the business number including country code, using digits only,
and `BUSINESS_LOCATION` to the confirmed business location when running the container.
Pass these with Docker's `-e` option. The named volume retains enquiries across container
replacements. Set up a retention process for customer information before publishing.

## Hosted deployment

This application needs a Node web service or a container host. Set `PORT` to the
platform-provided port and `INQUIRY_DIR` to a directory on persistent writable
storage. Configure `WHATSAPP_NUMBER` and `BUSINESS_LOCATION` with the business's
confirmed details. Start the application with `node server.mjs`.
