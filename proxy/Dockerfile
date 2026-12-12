FROM node:24-alpine
WORKDIR /opt/geckoscan
COPY --chown=node:node proxy/package.json ./proxy/
COPY --chown=node:node proxy/src ./proxy/src
COPY --chown=node:node shared ./shared
USER node
ENV HOST=0.0.0.0 PORT=8787
EXPOSE 8787
CMD ["node", "proxy/src/server.ts"]
