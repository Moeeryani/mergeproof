FROM python:3.12-alpine@sha256:cacea6413405af7efdaae645a67f890109dc8a3b5f138162491a2e56e87306a8
RUN apk --no-cache upgrade
COPY python-requirements.txt /opt/mergeproof/requirements.txt
RUN python -m pip install --no-cache-dir --disable-pip-version-check --only-binary=:all: --require-hashes --upgrade -r /opt/mergeproof/requirements.txt
