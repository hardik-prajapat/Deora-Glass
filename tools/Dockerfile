FROM node:24-alpine

WORKDIR /app
COPY server.mjs package.json ./
COPY data/catalog.json data/services.json ./data/
COPY public/ ./public/

ENV PORT=3000
ENV INQUIRY_DIR=/var/lib/deora/inquiries
EXPOSE 3000
VOLUME ["/var/lib/deora/inquiries"]
CMD ["node", "server.mjs"]
