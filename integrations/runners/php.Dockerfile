FROM python:3.12-alpine@sha256:cacea6413405af7efdaae645a67f890109dc8a3b5f138162491a2e56e87306a8
RUN apk --no-cache upgrade \
    && apk --no-cache add 'busybox>=1.38.0-r13' 'sqlite-libs>=3.54.1-r1' 'krb5-libs>=1.22.5-r0'
COPY python-requirements.txt /opt/mergeproof/requirements.txt
RUN grep '^pip==' /opt/mergeproof/requirements.txt > /tmp/pip.txt \
    && python -m pip install --no-cache-dir --disable-pip-version-check --only-binary=:all: --require-hashes --upgrade -r /tmp/pip.txt \
    && rm /tmp/pip.txt
RUN apk --no-cache add php85 php85-ctype php85-dom php85-mbstring php85-phar php85-tokenizer php85-xml php85-xmlwriter
ADD --checksum=sha256:e978f66df57964888cc98c6a7734b4a4cdde7b87110f4a387603ed186c144f0b --chmod=0644 https://phar.phpunit.de/phpunit-13.5.4.phar /opt/mergeproof/phpunit.phar
# PHPUnit 13 records history beside the PHAR, which is read-only at runtime.
RUN printf '%s\n' '#!/bin/sh' 'exec php /opt/mergeproof/phpunit.phar --do-not-record-test-run-history "$@"' > /opt/mergeproof/phpunit \
    && chmod 0755 /opt/mergeproof/phpunit \
    && /opt/mergeproof/phpunit --version
