FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400
RUN apk --no-cache upgrade
WORKDIR /opt/mergeproof
COPY javascript/package.json javascript/npm-shrinkwrap.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
ENV NODE_PATH=/opt/mergeproof/node_modules
