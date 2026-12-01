FROM node:22-slim

ENV NODE_ENV=production \
    PORT=8123 \
    DATA_DIR=/data \
    TRUST_PROXY=1

WORKDIR /app
COPY . .

# The app has no dependencies. The database lives on a mounted volume at /data.
RUN useradd --create-home --uid 10001 app && mkdir -p /data && chown app /data
USER app
VOLUME ["/data"]
EXPOSE 8123

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
