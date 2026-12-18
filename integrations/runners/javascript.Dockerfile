FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498
WORKDIR /opt/mergeproof
COPY javascript/package.json javascript/npm-shrinkwrap.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
ENV NODE_PATH=/opt/mergeproof/node_modules
