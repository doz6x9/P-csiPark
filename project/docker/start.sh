#!/bin/sh
# Brings the service's database schema up to date (when it has one), then
# starts the service. Postgres may still be starting, so the update is retried.
set -e
if [ -f prisma/contract.prisma ]; then
	tries=0
	until bunx prisma db update --no-interactive >/tmp/db-update.log 2>&1; do
		tries=$((tries + 1))
		if [ "$tries" -ge 20 ]; then
			cat /tmp/db-update.log
			echo "database update failed" >&2
			exit 1
		fi
		sleep 2
	done
	echo "database schema is up to date"
fi
exec "$@"
