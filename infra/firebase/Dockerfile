FROM node:26.15.1
RUN apt-get update && apt-get install -y --no-install-recommends openjdk-21-jre-headless curl && rm -rf /var/lib/apt/lists/*
RUN npm install -g firebase-tools@15
WORKDIR /emulators
COPY firebase.json *.rules .
CMD ["firebase","emulators:start","--project","demo-publish","--import=/data/state","--export-on-exit=/data/state"]
