#!/usr/bin/env bash
# Paradev teardown — gem-eshop
#
# Deliberately a no-op, and here is why: setup starts nothing that belongs to a
# single workspace. MySQL/MariaDB is the host's shared XAMPP service (other
# workspaces and the main checkout use the same gem_eshop database), so
# stopping the server or dropping the schema here would break them.
# node_modules and the copied .env live inside the worktree and disappear with
# it. If per-workspace databases are ever introduced, drop
# "${MYSQL_DATABASE}" here — scoped strictly to this workspace's name.
set -euo pipefail

printf '[teardown] nothing to stop: MySQL is shared, worktree files are removed with the workspace\n'
