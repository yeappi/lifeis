FROM node:22-alpine
WORKDIR /app
RUN npm install --no-save --omit=dev web-push@3.6.7 && mkdir /data && chown node:node /data
COPY index.html manifest.json sw.js push-test.html icon-180.png icon-192.png icon-512.png ./
COPY push-server/server.cjs ./push-server/server.cjs
USER node
EXPOSE 8080
CMD ["node","push-server/server.cjs"]
