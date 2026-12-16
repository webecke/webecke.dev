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

# Ubuntu 24.04, pinned by digest. Update it with:
#   docker buildx imagetools inspect ubuntu:24.04   (the first Digest line)
DIGEST='sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391'
# Where to pull it from, in order. Docker Hub refuses anonymous pulls from GitHub's
# shared runners when too many come from one address (429 Too Many Requests), so it's
# the last resort. AWS's and Google's public mirrors of Docker's official images serve
# the same image under the same digest, and need no account. Pulling by digest means
# docker checks every byte, so a mirror can't hand us a different image.
REPOS=(
  public.ecr.aws/docker/library/ubuntu
  mirror.gcr.io/library/ubuntu
  docker.io/library/ubuntu
)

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

# Use the image if this job already has it; otherwise try each place a few times.
IMAGE=
for repo in "${REPOS[@]}"; do
  if docker image inspect "$repo@$DIGEST" >/dev/null 2>&1; then
    IMAGE="$repo@$DIGEST"
    break
  fi
done
attempt=1
while [ -z "$IMAGE" ] && [ "$attempt" -le 3 ]; do
  for repo in "${REPOS[@]}"; do
    if docker pull --quiet "$repo@$DIGEST" >/dev/null; then
      IMAGE="$repo@$DIGEST"
      break
    fi
    echo "couldn't pull $repo@$DIGEST (try $attempt)" >&2
  done
  if [ -z "$IMAGE" ]; then
    sleep $((attempt * 10))
    attempt=$((attempt + 1))
  fi
done
if [ -z "$IMAGE" ]; then
  echo "couldn't pull the sandbox image from any registry" >&2
  exit 1
fi

exec docker run --rm --init \
  --user "$(id -u):$(id -g)" \
  --network none \
  --cap-drop ALL --security-opt no-new-privileges \
  --read-only --tmpfs /tmp:exec \
  --volume "$node_dir:$node_dir:ro" \
  --volume "$certs:/etc/ssl/certs/ca-certificates.crt:ro" \
  --volume "$dir:/work" --workdir /work \
  --env HOME=/tmp --env CI=true --env PATH="$node_dir/bin:/usr/bin:/bin" \
  "$IMAGE" bash -euo pipefail -c "$script" sandbox "$@"
