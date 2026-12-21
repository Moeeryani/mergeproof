FROM python:3.12-alpine@sha256:cacea6413405af7efdaae645a67f890109dc8a3b5f138162491a2e56e87306a8 AS plain
RUN apk --no-cache upgrade \
    && apk --no-cache add 'busybox>=1.38.0-r13' 'sqlite-libs>=3.54.1-r1' 'krb5-libs>=1.22.5-r0'
COPY python-requirements.txt /opt/mergeproof/requirements.txt
RUN grep '^pip==' /opt/mergeproof/requirements.txt > /tmp/pip.txt \
    && python -m pip install --no-cache-dir --disable-pip-version-check --only-binary=:all: --require-hashes --upgrade -r /tmp/pip.txt \
    && rm /tmp/pip.txt

FROM plain
RUN python -m pip install --no-cache-dir --disable-pip-version-check --only-binary=:all: --require-hashes --upgrade -r /opt/mergeproof/requirements.txt
