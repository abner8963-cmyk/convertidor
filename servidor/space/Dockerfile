# Space de Hugging Face (Docker) para «HTML a PDF» de Navaja PDF.
FROM denoland/deno:debian-2.9.9
RUN apt-get update && apt-get install -y --no-install-recommends \
      chromium fonts-noto-core fonts-noto-color-emoji fonts-noto-cjk fonts-liberation fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 1000 usuario || true
USER 1000
ENV HOME=/home/usuario DENO_DIR=/home/usuario/.deno CHROME=/usr/bin/chromium PORT=7860
WORKDIR /home/usuario/app
COPY --chown=1000 src/comun.js src/html-pagina.js src/url-publica.js ./src/
COPY --chown=1000 space/main.js space/deno.json ./space/
RUN deno cache --config space/deno.json space/main.js
EXPOSE 7860
CMD ["deno", "run", "--config", "space/deno.json", "--allow-net", "--allow-env", "--allow-read", "--allow-write", "--allow-run", "--allow-sys", "space/main.js"]
