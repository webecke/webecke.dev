#!/usr/bin/env bash
# Runs app code (builds, typechecks, tests) in a throwaway container, so nothing an app
# runs can reach the CI job around it. See "Deploy" and "Security rules" in
# docs/platform-spec.md.
#
#   .github/sandbox.sh <dir> <script> [args…]
#
# Copies the checkout (the current folder, node_modules included, .git left out) to
# <dir>, a new or empty folder, then runs <script> with bash in the container, from that copy,
# with args as $1, $2… The container sees only the copy and, read-only, the job's Node.
# It runs as the job's user with no network, no capabilities and no docker socket, and
# everything it started is gone when it ends. So app code never sees the job's tokens
# (actions get ACTIONS_RUNTIME_TOKEN, which can upload and delete the run's artifacts),
# can't leave a process behind for later steps, and can't change the checkout.
#
# Afterwards treat <dir> as untrusted: read files from it, never run anything in it
# (not even git), and copy out only what you check.
set -euo pipefail

# Ubuntu 24.04, pinned by digest. It comes from Google's mirror of Docker Hub, because
# Docker Hub limits pulls by IP address without sign-in, and GitHub's runners share
# addresses, so their pulls often get refused. The digest pins the exact bytes (docker
# checks them), so the mirror can't hand over a different image. Update it with:
#   docker buildx imagetools inspect ubuntu:24.04   (the first Digest line)
IMAGE='mirror.gcr.io/library/ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391'

if [ $# -lt 2 ]; then
  echo "usage: $0 <dir> <script> [args…]" >&2
  exit 2
fi
dir=$1
script=$2
shift 2

if [ -e "$dir" ] && [ -n "$(ls -A "$dir")" ]; then
  echo "$dir isn't empty; the sandbox needs a new folder" >&2
  exit 2
fi
mkdir -p "$dir"
dir=$(cd "$dir" && pwd -P)
tar --exclude=./.git -cf - . | tar -xf - -C "$dir"

node_bin=$(command -v node)
node_dir=$(dirname "$(dirname "$node_bin")")

# The image has no CA certificates, and workerd (Worker tests) won't start without
# them. Lend it the runner's, read-only (/etc/ssl/cert.pem is macOS, for trying this
# locally).
certs=
for f in /etc/ssl/certs/ca-certificates.crt /etc/ssl/cert.pem; do
  if [ -f "$f" ]; then
    certs=$(realpath "$f")
    break
  fi
done
if [ -z "$certs" ]; then
  echo "no CA certificates found on this machine" >&2
  exit 1
fi

# Pull it first, trying again a few times: a registry can refuse for a moment, and that
# shouldn't fail the job. Then the run below never pulls.
if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  for wait in 10 30 60 done; do
    if docker pull --quiet "$IMAGE" >/dev/null; then
      break
    fi
    if [ "$wait" = done ]; then
      echo "couldn't pull the sandbox image $IMAGE" >&2
      exit 1
    fi
    echo "pulling the sandbox image failed; trying again in ${wait}s" >&2
    sleep "$wait"
  done
fi

exec docker run --rm --init --pull never \
  --user "$(id -u):$(id -g)" \
  --network none \
  --cap-drop ALL --security-opt no-new-privileges \
  --read-only --tmpfs /tmp:exec \
  --volume "$node_dir:$node_dir:ro" \
  --volume "$certs:/etc/ssl/certs/ca-certificates.crt:ro" \
  --volume "$dir:/work" --workdir /work \
  --env HOME=/tmp --env CI=true --env PATH="$node_dir/bin:/usr/bin:/bin" \
  "$IMAGE" bash -euo pipefail -c "$script" sandbox "$@"
