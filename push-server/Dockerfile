FROM node:22-alpine
WORKDIR /app
RUN npm install --no-save --omit=dev web-push@3.6.7 && mkdir /data && chown node:node /data
COPY push-server/worker.cjs ./push-server/worker.cjs
USER node
CMD ["node","push-server/worker.cjs"]
