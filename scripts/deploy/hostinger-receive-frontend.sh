#!/usr/bin/env bash
set -euo pipefail

target="${1:?missing frontend target}"
case "$target" in
    staging|apex) ;;
    *) echo 'Unknown frontend deployment target' >&2; exit 64 ;;
esac

request="${SSH_ORIGINAL_COMMAND:-}"
if [[ "$request" == check-credential ]]; then
    printf 'Hostinger frontend credential verified for %s.\n' "$target"
    exit 0
fi

pattern="^deploy [0-9a-f]{40} $target$"
if [[ ! "$request" =~ $pattern ]]; then
    echo 'This frontend key cannot publish that target' >&2
    exit 64
fi

exec /usr/local/libexec/dvi-sb-receive frontend
