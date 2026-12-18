FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e
RUN export DEBIAN_FRONTEND=noninteractive \
    && apt-get -o APT::Update::Error-Mode=any update \
    && apt-get -y --no-install-recommends upgrade \
    && apt-get install -y --no-install-recommends python3 phpunit \
    && mkdir -p /opt/mergeproof \
    && ln -s /usr/bin/phpunit /opt/mergeproof/phpunit \
    && rm -rf /var/lib/apt/lists/*
