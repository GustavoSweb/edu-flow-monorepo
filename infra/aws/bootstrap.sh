#!/bin/bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

apt-get -o Acquire::Retries=12 update
apt-get -o Acquire::Retries=12 install -y --no-install-recommends docker.io docker-compose-v2 ca-certificates git
systemctl enable --now docker

if [[ ! -f /swapfile ]]; then
  fallocate -l 1G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
fi
