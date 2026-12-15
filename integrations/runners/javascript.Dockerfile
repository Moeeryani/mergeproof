FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498
WORKDIR /opt/mergeproof
RUN npm install --ignore-scripts --no-audit --no-fund jest@30.2.0 vitest@3.2.6
ENV NODE_PATH=/opt/mergeproof/node_modules
