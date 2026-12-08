# Einrichter und Pforte des Demohauses: Node ohne Pakete. Basis mit Tag und Digest aus versions.env.
ARG NODE_IMAGE
FROM ${NODE_IMAGE}
WORKDIR /app
COPY main.mjs pforte.mjs daten.sha256 ./
COPY lib/ ./lib/
COPY evcc/ ./evcc/
COPY texte/ ./texte/
# node:sqlite ist in Node 24 noch „experimentell“; die Warnung dazu stört nur die Ausgabe
ENV NODE_OPTIONS=--disable-warning=ExperimentalWarning \
    TZ=Europe/Berlin
ENTRYPOINT ["node", "/app/main.mjs"]
