FROM node:24-alpine3.23
RUN apk add --no-cache py3-reportlab font-dejavu
WORKDIR /opt/verhuisinventaris
COPY server.mjs inventory.mjs print_inventory.py icon.png ./
COPY web/ ./web/
CMD ["node", "server.mjs"]
