FROM node:24-alpine
WORKDIR /opt/verhuisinventaris
COPY server.mjs inventory.mjs icon.png ./
COPY web/ ./web/
CMD ["node", "server.mjs"]
