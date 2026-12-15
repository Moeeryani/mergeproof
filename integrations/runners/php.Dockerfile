FROM debian:bookworm-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends python3 phpunit && mkdir -p /opt/mergeproof && ln -s /usr/bin/phpunit /opt/mergeproof/phpunit && rm -rf /var/lib/apt/lists/*
